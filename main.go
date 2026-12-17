package main

import (
	"bytes"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"strings"
	"sync"
	"time"
)

//go:embed web
var assets embed.FS
var safeName = regexp.MustCompile("^[a-zA-Z0-9_-]{2,64}$")
var mu sync.Mutex
var data = env("DATA_DIR", "data")
var sessions = map[string]session{}

type session struct {
	User  string
	Until time.Time
}
type item struct {
	Code        string `json:"code"`
	Name        string `json:"name"`
	Sets        int    `json:"sets"`
	Reps        int    `json:"reps,omitempty"`
	Seconds     int    `json:"seconds,omitempty"`
	RestSeconds int    `json:"restSeconds"`
}
type course struct {
	Week  int    `json:"week"`
	Day   int    `json:"day"`
	Title string `json:"title"`
	Items []item `json:"items"`
}
type plan struct {
	Format   string   `json:"format"`
	Title    string   `json:"title"`
	Version  int      `json:"version"`
	Weeks    int      `json:"weeks"`
	Sessions []course `json:"sessions"`
}
type entry struct {
	ID, Kind string
	Rev      int
	Deleted  bool
	Value    json.RawMessage
}
type account struct {
	Salt, Hash, Agent string
	Records           map[string]entry
	Shares            map[string]json.RawMessage
}
type input struct {
	User, Password, ID, Prompt string
	Changes                    []entry
	Plan                       json.RawMessage
}

func env(key, fallback string) string {
	if s := os.Getenv(key); s != "" {
		return s
	}
	return fallback
}
func token() string          { b := make([]byte, 32); rand.Read(b); return hex.EncodeToString(b) }
func digest(s string) string { h := sha256.Sum256([]byte(s)); return hex.EncodeToString(h[:]) }
func derive(pass, salt string) string {
	b, err := pbkdf2.Key(sha256.New, pass, []byte(salt), 600000, 32)
	if err != nil {
		panic(err)
	}
	return hex.EncodeToString(b)
}
func read(u string) (account, error) {
	var a account
	if !safeName.MatchString(u) {
		return a, errors.New("invalid username")
	}
	b, e := os.ReadFile(filepath.Join(data, u+".json"))
	if e != nil {
		return a, e
	}
	e = json.Unmarshal(b, &a)
	return a, e
}
func save(u string, a account) error {
	b, e := json.Marshal(a)
	if e != nil {
		return e
	}
	if len(b) > 64<<20 {
		return errors.New("account quota")
	}
	f, e := os.CreateTemp(data, ".tmp")
	if e != nil {
		return e
	}
	defer os.Remove(f.Name())
	_, e = f.Write(b)
	if e == nil {
		e = f.Sync()
	}
	ce := f.Close()
	if e != nil {
		return e
	}
	if ce != nil {
		return ce
	}
	return os.Rename(f.Name(), filepath.Join(data, u+".json"))
}
func add(u, pass string) error {
	if !safeName.MatchString(u) || len(pass) < 12 || len(pass) > 256 {
		return errors.New("name: 2-64 letters, digits, _ or -; password: 12-256 bytes")
	}
	if _, err := read(u); !os.IsNotExist(err) {
		return errors.New("account exists or inaccessible")
	}
	salt := token()
	return save(u, account{salt, derive(pass, salt), "", map[string]entry{}, map[string]json.RawMessage{}})
}

var codePattern = regexp.MustCompile("^[a-z][a-z0-9_]{0,63}$")
var recordPattern = regexp.MustCompile("^[0-9a-f]{24}$")

func validPlan(raw json.RawMessage) bool {
	var p plan
	d := json.NewDecoder(bytes.NewReader(raw))
	d.DisallowUnknownFields()
	if len(raw) > 1<<20 || d.Decode(&p) != nil || p.Format != "training-plan" || p.Version != 1 || p.Weeks < 1 || p.Weeks > 52 || len(p.Sessions) == 0 || len(p.Sessions) > 364 || strings.TrimSpace(p.Title) == "" || len([]rune(p.Title)) > 80 {
		return false
	}
	canonical, _ := json.Marshal(p)
	var original, clean any
	if json.Unmarshal(raw, &original) != nil || json.Unmarshal(canonical, &clean) != nil || !reflect.DeepEqual(original, clean) {
		return false
	}
	seen := map[int]bool{}
	for _, c := range p.Sessions {
		key := c.Week*7 + c.Day
		if c.Day < 1 || c.Day > 7 || c.Week < 1 || c.Week > p.Weeks || seen[key] || strings.TrimSpace(c.Title) == "" || len([]rune(c.Title)) > 48 || len(c.Items) < 1 || len(c.Items) > 32 {
			return false
		}
		seen[key] = true
		for _, x := range c.Items {
			if !codePattern.MatchString(x.Code) || strings.TrimSpace(x.Name) == "" || len([]rune(x.Name)) > 60 || x.Sets < 1 || x.Sets > 30 || (x.Reps > 0) == (x.Seconds > 0) || x.Reps < 0 || x.Reps > 999 || x.Seconds < 0 || x.Seconds > 86400 || x.RestSeconds < 0 || x.RestSeconds > 3600 {
				return false
			}
		}
	}
	return true
}
func reply(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}
func fail(w http.ResponseWriter, status int, msg string) {
	reply(w, status, map[string]string{"error": msg})
}

var loginSlots = make(chan struct{}, 2)
var failures = map[string][]time.Time{}

func login(w http.ResponseWriter, i input) {
	select {
	case loginSlots <- struct{}{}:
		defer func() { <-loginSlots }()
	default:
		fail(w, 429, "稍后再试")
		return
	}
	if len(i.Password) > 256 || !safeName.MatchString(i.User) {
		fail(w, 400, "账号或密码格式错误")
		return
	}
	mu.Lock()
	a, e := read(i.User)
	now := time.Now()
	if e == nil {
		l := failures[i.User]
		for len(l) > 0 && now.Sub(l[0]) > time.Minute {
			l = l[1:]
		}
		if len(l) >= 6 {
			mu.Unlock()
			fail(w, 429, "一分钟后再试")
			return
		}
		failures[i.User] = append(l, now)
	}
	mu.Unlock()
	password := derive(i.Password, a.Salt)
	if e != nil || subtle.ConstantTimeCompare([]byte(password), []byte(a.Hash)) != 1 {
		fail(w, 401, "账号或密码不正确")
		return
	}
	mu.Lock()
	defer mu.Unlock()
	delete(failures, i.User)
	for k, s := range sessions {
		if now.After(s.Until) {
			delete(sessions, k)
		}
	}
	t := token()
	sessions[digest(t)] = session{i.User, now.Add(30 * 24 * time.Hour)}
	reply(w, 200, map[string]string{"token": t})
}
func api(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if r.Header.Get("Origin") == "https://appassets.androidplatform.net" {
		w.Header().Set("Access-Control-Allow-Origin", "https://appassets.androidplatform.net")
		w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
	}
	if r.Method == "OPTIONS" {
		w.WriteHeader(204)
		return
	}
	if r.Method != "POST" {
		fail(w, 405, "需要 POST")
		return
	}
	action := strings.TrimPrefix(r.URL.Path, "/api/")
	var i input
	r.Body = http.MaxBytesReader(w, r.Body, 6<<20)
	if json.NewDecoder(r.Body).Decode(&i) != nil {
		fail(w, 400, "请求无效或过大")
		return
	}
	if action == "login" {
		login(w, i)
		return
	}
	auth := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
	mu.Lock()
	locked := true
	defer func() {
		if locked {
			mu.Unlock()
		}
	}()
	key := digest(auth)
	s, ok := sessions[key]
	agent := strings.HasPrefix(action, "agent/")
	if agent {
		s.User = i.User
	} else if !ok || time.Now().After(s.Until) {
		fail(w, 401, "请重新登录，同步数据已留在本机")
		return
	}
	a, err := read(s.User)
	if err != nil || agent && (a.Agent == "" || subtle.ConstantTimeCompare([]byte(a.Agent), []byte(key)) != 1) {
		fail(w, 403, "未授权")
		return
	}
	var result any = map[string]bool{"ok": true}
	switch action {
	case "logout":
		delete(sessions, key)
		reply(w, 200, result)
		return
	case "sync":
		if len(i.Changes) > 10000 {
			fail(w, 400, "变更过多")
			return
		}
		conflicts := []entry{}
		for _, x := range i.Changes {
			if !recordPattern.MatchString(x.ID) || !allowed(x.Kind) || len(x.Value) > 2<<20 || !x.Deleted && !bytes.HasPrefix(bytes.TrimSpace(x.Value), []byte("{")) {
				fail(w, 400, "记录格式错误")
				return
			}
			old := a.Records[x.ID]
			if x.Rev != old.Rev {
				if old.Kind == x.Kind && old.Deleted == x.Deleted && bytes.Equal(old.Value, x.Value) {
					continue
				}
				if old.ID == "" {
					old.ID = x.ID
					old.Deleted = true
				}
				conflicts = append(conflicts, old)
				continue
			}
			x.Rev++
			a.Records[x.ID] = x
		}
		if len(conflicts) > 0 {
			reply(w, 409, map[string]any{"conflicts": conflicts})
			return
		}
		result = map[string]any{"records": a.Records}
		if len(i.Changes) == 0 {
			mu.Unlock()
			locked = false
			reply(w, 200, result)
			return
		}
	case "publish":
		if !validPlan(i.Plan) {
			fail(w, 400, "分享内容不符合计划格式")
			return
		}
		if len(a.Shares) >= 100 {
			fail(w, 400, "请先撤回旧版本")
			return
		}
		a.Shares[token()[:24]] = i.Plan
	case "withdraw":
		delete(a.Shares, i.ID)
	case "library":
		files, _ := os.ReadDir(data)
		list := []any{}
		for _, f := range files {
			if !strings.HasSuffix(f.Name(), ".json") {
				continue
			}
			u := strings.TrimSuffix(f.Name(), ".json")
			owner, e := read(u)
			if e != nil {
				continue
			}
			for id, p := range owner.Shares {
				list = append(list, map[string]any{"id": id, "mine": u == s.User, "plan": p})
			}
		}
		reply(w, 200, list)
		return
	case "agent-key":
		t := token()
		a.Agent = digest(t)
		result = map[string]string{"key": t}
	case "revoke-key":
		a.Agent = ""
	case "agent/plans":
		plans := map[string]json.RawMessage{}
		for id, x := range a.Records {
			if !x.Deleted && x.Kind == "plan" {
				var v struct{ Plan json.RawMessage }
				if json.Unmarshal(x.Value, &v) == nil && validPlan(v.Plan) {
					plans[id] = v.Plan
				}
			}
		}
		reply(w, 200, plans)
		return
	case "agent/draft":
		if !validPlan(i.Plan) {
			fail(w, 400, "计划格式错误")
			return
		}
		id := token()[:24]
		v, _ := json.Marshal(map[string]any{"plan": i.Plan})
		a.Records[id] = entry{id, "proposal", 1, false, v}
	case "ai":
		mu.Unlock()
		locked = false
		generate(w, r, i)
		return
	default:
		fail(w, 404, "接口不存在")
		return
	}
	if save(s.User, a) != nil {
		fail(w, 500, "保存失败，请检查磁盘")
		return
	}
	reply(w, 200, result)
}
func allowed(k string) bool {
	switch k {
	case "plan", "workout", "body", "exercise", "proposal", "goal", "template":
		return true
	}
	return false
}
func generate(w http.ResponseWriter, r *http.Request, i input) {
	url := os.Getenv("AI_URL")
	if url == "" || len(i.Prompt) > 16000 || !validPlan(i.Plan) {
		fail(w, 400, "未配置模型或计划格式无效，请用本地编排")
		return
	}
	schema, _ := assets.ReadFile("web/schema.json")
	body, _ := json.Marshal(map[string]any{"model": os.Getenv("AI_MODEL"), "messages": []map[string]string{
		{"role": "system", "content": "你是训练计划编辑器。根据用户要求编排或修改，未提及的项目保持不变。只返回符合以下 schema 的完整 JSON，不要 Markdown。每周每天最多一堂。不要输出个人数据。" + string(schema)},
		{"role": "user", "content": i.Prompt + "\n当前计划数据\n" + string(i.Plan)}}})
	req, e := http.NewRequestWithContext(r.Context(), "POST", url, bytes.NewReader(body))
	if e != nil {
		fail(w, 500, "模型地址配置有误")
		return
	}
	req.Header.Set("Content-Type", "application/json")
	if k := os.Getenv("AI_KEY"); k != "" {
		req.Header.Set("Authorization", "Bearer "+k)
	}
	client := http.Client{Timeout: 80 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, e := client.Do(req)
	if e != nil {
		fail(w, 502, "模型连接失败")
		return
	}
	defer res.Body.Close()
	var output struct {
		Choices []struct{ Message struct{ Content string } }
	}
	if res.StatusCode != 200 || json.NewDecoder(io.LimitReader(res.Body, 3<<20)).Decode(&output) != nil || len(output.Choices) == 0 {
		fail(w, 502, "模型返回错误，请检查配置")
		return
	}
	p := json.RawMessage(strings.TrimSpace(output.Choices[0].Message.Content))
	if !json.Valid(p) || !validPlan(p) {
		fail(w, 422, "模型返回的计划未通过校验，原计划已保留")
		return
	}
	reply(w, 200, p)
}
func handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/api/", api)
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, "ok") })
	files, _ := fs.Sub(assets, "web")
	mux.Handle("/", http.FileServer(http.FS(files)))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
		mux.ServeHTTP(w, r)
	})
}
func main() {
	if e := os.MkdirAll(data, 0700); e != nil {
		log.Fatal(e)
	}
	if len(os.Args) == 3 && os.Args[1] == "add-user" {
		if e := add(os.Args[2], os.Getenv("NEW_PASSWORD")); e != nil {
			log.Fatal(e)
		}
		fmt.Println("OK")
		return
	}
	addr := env("LISTEN", "127.0.0.1:8765")
	log.Println("Training Log", addr)
	srv := http.Server{Addr: addr, Handler: handler(), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 30 * time.Second, WriteTimeout: 100 * time.Second, IdleTimeout: 60 * time.Second}
	log.Fatal(srv.ListenAndServe())
}
