package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestWorkflow(t *testing.T) {
	data = t.TempDir()
	sessions = map[string]session{}
	h := handler()
	post := func(action, key string, body any, code int) []byte {
		t.Helper()
		data, _ := json.Marshal(body)
		req := httptest.NewRequest("POST", "/api/"+action, bytes.NewReader(data))
		req.Header.Set("Authorization", "Bearer "+key)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		if w.Code != code {
			t.Fatalf("%s: got %d want %d: %s", action, w.Code, code, w.Body.String())
		}
		return w.Body.Bytes()
	}
	loginAs := func(name string) string {
		pass := token()
		if e := add(name, pass); e != nil {
			t.Fatal(e)
		}
		var result map[string]string
		json.Unmarshal(post("login", "", input{User: name, Password: pass}, 200), &result)
		return result["token"]
	}
	a, b := loginAs("person1"), loginAs("person2")
	x := entry{"1234567890abcde123456789", "workout", 0, false, json.RawMessage(`{"title":"private","moves":[]}`)}
	push := func(x entry, status int) { post("sync", a, input{Changes: []entry{x}}, status) }
	push(x, 200)
	push(x, 200)
	if bytes.Contains(post("sync", b, input{}, 200), []byte("private")) {
		t.Fatal("cross-account disclosure")
	}
	x.Value = json.RawMessage(`{"title":"edited","moves":[]}`)
	push(x, 409)
	x.Rev = 1
	push(x, 200)
	x.Rev = 2
	x.Deleted = true
	x.Value = nil
	push(x, 200)
	if !bytes.Contains(post("sync", a, input{}, 200), []byte(`"Deleted":true`)) {
		t.Fatal("tombstone lost")
	}
	p, _ := assets.ReadFile("web/example.json")
	post("publish", a, input{Plan: json.RawMessage(`{"weight":75}`)}, 400)
	post("publish", a, input{Plan: p}, 200)
	var list []struct {
		ID   string
		Mine bool
	}
	json.Unmarshal(post("library", b, input{}, 200), &list)
	if len(list) != 1 || list[0].Mine {
		t.Fatal("library")
	}
	post("withdraw", b, input{ID: list[0].ID}, 200)
	if !bytes.Contains(post("library", b, input{}, 200), []byte("training-plan")) {
		t.Fatal("unauthorized withdrawal")
	}
	post("withdraw", a, input{ID: list[0].ID}, 200)
	if bytes.Contains(post("library", b, input{}, 200), []byte("training-plan")) {
		t.Fatal("withdrawal")
	}
	var result map[string]string
	json.Unmarshal(post("agent-key", a, input{}, 200), &result)
	k := result["key"]
	post("sync", k, input{}, 401)
	post("publish", k, input{Plan: p}, 401)
	post("agent/draft", k, input{User: "person2", Plan: p}, 403)
	post("agent/draft", k, input{User: "person1", Plan: p}, 200)
	if !bytes.Contains(post("sync", a, input{}, 200), []byte("proposal")) {
		t.Fatal("draft missing")
	}
	post("revoke-key", a, input{}, 200)
	post("agent/plans", k, input{User: "person1"}, 403)
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		reply(w, 200, map[string]any{"choices": []any{map[string]any{"message": map[string]string{"content": string(p)}}}})
	}))
	defer backend.Close()
	t.Setenv("AI_URL", backend.URL)
	post("ai", a, input{Prompt: "test", Plan: p}, 200)
	tpl := entry{"0123456789abcdef01234567", "template", 0, false, json.RawMessage(`{"title":"my workout","items":[{"code":"ex_0_1","name":"Dumbbell","sets":3,"reps":10,"restSeconds":90}]}`)}
	push(tpl, 200)
	if !bytes.Contains(post("sync", a, input{}, 200), []byte("my workout")) || bytes.Contains(post("sync", b, input{}, 200), []byte("my workout")) {
		t.Fatal("template sync isolation")
	}
	tpl.Rev = 1
	tpl.Deleted = true
	tpl.Value = nil
	push(tpl, 200)
	post("logout", a, input{}, 200)
	post("sync", a, input{}, 401)
}
