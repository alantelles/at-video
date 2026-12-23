package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
)

func putUserState(t *testing.T, handler http.Handler, cookie *http.Cookie, payload map[string]any) *http.Response {
	t.Helper()
	body, _ := json.Marshal(payload)
	req := httptest.NewRequest(http.MethodPut, "/api/user/state", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if cookie != nil {
		req.AddCookie(cookie)
	}
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	return rec.Result()
}

func TestUserStateProgressLikeWatchedAndPersistence(t *testing.T) {
	srv, _, cachePath := setupTestServer(t)
	srv.configPath = filepath.Join(t.TempDir(), "config.json")
	handler := srv.routes()

	// Unauthenticated -> 401
	res := putUserState(t, handler, nil, map[string]any{"path": "/media/infantil/Desenho%20Teste/episodio.webm", "liked": true})
	if res.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 unauthenticated, got %d", res.StatusCode)
	}

	kidsResp := doLogin(t, handler, "kids", "123", "")
	kidsCookie := findCookie(kidsResp.Cookies(), sessionCookieName)

	adminResp := doLogin(t, handler, "admin", "123", "")
	adminCookie := findCookie(adminResp.Cookies(), sessionCookieName)

	infantilPath := "/media/infantil/Desenho%20Teste/episodio.webm"
	filmesPath := "/media/filmes/Filme%20Teste/video.mp4"

	// Viewer forbidden on filmes
	res = putUserState(t, handler, kidsCookie, map[string]any{"path": filmesPath, "liked": true})
	if res.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for viewer on filmes, got %d", res.StatusCode)
	}

	// Save progress > 3 min from end (600s total, 300s pos -> 300s left > 180s)
	res = putUserState(t, handler, kidsCookie, map[string]any{
		"path":     infantilPath,
		"position": 300,
		"duration": 600,
	})
	if res.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 saving progress, got %d", res.StatusCode)
	}
	var st UserMediaState
	if err := json.NewDecoder(res.Body).Decode(&st); err != nil {
		t.Fatal(err)
	}
	if st.Position != 300 || st.Duration != 600 || st.Watched {
		t.Fatalf("unexpected state after mid progress: %+v", st)
	}

	// Like the movie
	res = putUserState(t, handler, kidsCookie, map[string]any{
		"path":  infantilPath,
		"liked": true,
	})
	if res.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 liking movie, got %d", res.StatusCode)
	}
	st = UserMediaState{}
	_ = json.NewDecoder(res.Body).Decode(&st)
	if !st.Liked || st.Position != 300 {
		t.Fatalf("expected liked=true and position preserved at 300, got %+v", st)
	}

	// Save progress <= 3 min from end (600s total, 420s pos -> 180s left <= 180s) => marks watched & clears position
	res = putUserState(t, handler, kidsCookie, map[string]any{
		"path":     infantilPath,
		"position": 420,
		"duration": 600,
	})
	if res.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 saving near-end progress, got %d", res.StatusCode)
	}
	st = UserMediaState{}
	_ = json.NewDecoder(res.Body).Decode(&st)
	if !st.Watched || st.Position != 0 || !st.Liked {
		t.Fatalf("expected watched=true, position=0, liked=true near end, got %+v", st)
	}

	// Isolation: admin should NOT see kids' state in /api/catalog
	req := httptest.NewRequest(http.MethodGet, "/api/catalog", nil)
	req.AddCookie(adminCookie)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	var adminCat CatalogResponse
	_ = json.NewDecoder(rec.Body).Decode(&adminCat)
	if len(adminCat.UserStates) != 0 {
		t.Fatalf("expected empty user_states for admin, got %+v", adminCat.UserStates)
	}

	// Reload from disk simulates server restart
	srv2 := newServer(srv.cfg, srv.frontendRoot, cachePath, srv.collections, srv.collectionOrder)
	srv2.loadUserState()
	srv2.loadSessions()
	handler2 := srv2.routes()

	req = httptest.NewRequest(http.MethodGet, "/api/catalog", nil)
	req.AddCookie(kidsCookie)
	rec = httptest.NewRecorder()
	handler2.ServeHTTP(rec, req)
	var kidsCat CatalogResponse
	_ = json.NewDecoder(rec.Body).Decode(&kidsCat)
	got, ok := kidsCat.UserStates[infantilPath]
	if !ok || !got.Watched || !got.Liked {
		t.Fatalf("expected persisted watched+liked state for kids after restart, got %+v", kidsCat.UserStates)
	}

	// Toggle watched=false and liked=false cleans up entry
	res = putUserState(t, handler2, kidsCookie, map[string]any{
		"path":    infantilPath,
		"watched": false,
		"liked":   false,
	})
	if res.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 clearing flags, got %d", res.StatusCode)
	}
	states := srv2.getUserStatesCopy("kids")
	if len(states) != 0 {
		t.Fatalf("expected empty state map after clearing all flags, got %+v", states)
	}
}

func TestUserThemePerProfile(t *testing.T) {
	if got := normalizeTheme(""); got != "dark" {
		t.Fatalf("expected default theme dark, got %q", got)
	}
	if got := normalizeTheme("invalid"); got != "dark" {
		t.Fatalf("expected fallback theme dark, got %q", got)
	}
	if got := normalizeTheme("Gold-Copper"); got != "gold-copper" {
		t.Fatalf("expected gold-copper, got %q", got)
	}

	srv, _, _ := setupTestServer(t)
	srv.configPath = filepath.Join(t.TempDir(), "config.json")
	handler := srv.routes()
	adminResp := doLogin(t, handler, "admin", "123", "")
	adminCookie := findCookie(adminResp.Cookies(), sessionCookieName)
	kidsResp := doLogin(t, handler, "kids", "123", "")
	kidsCookie := findCookie(kidsResp.Cookies(), sessionCookieName)

	// Unauthorized returns 401
	req := httptest.NewRequest(http.MethodPut, "/api/user/theme", bytes.NewReader([]byte(`{"theme":"blue"}`)))
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", rec.Code)
	}

	// Kids updates own theme to gold-copper
	req = httptest.NewRequest(http.MethodPut, "/api/user/theme", bytes.NewReader([]byte(`{"theme":"gold-copper"}`)))
	req.AddCookie(kidsCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	// Kids sees gold-copper in /api/catalog
	req = httptest.NewRequest(http.MethodGet, "/api/catalog", nil)
	req.AddCookie(kidsCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	var kidsCat CatalogResponse
	if err := json.NewDecoder(rec.Body).Decode(&kidsCat); err != nil {
		t.Fatalf("decode kids catalog: %v", err)
	}
	if kidsCat.Theme != "gold-copper" {
		t.Fatalf("expected kids theme gold-copper, got %q", kidsCat.Theme)
	}

	// Admin still has default dark theme
	req = httptest.NewRequest(http.MethodGet, "/api/catalog", nil)
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	var adminCat CatalogResponse
	if err := json.NewDecoder(rec.Body).Decode(&adminCat); err != nil {
		t.Fatalf("decode admin catalog: %v", err)
	}
	if adminCat.Theme != "dark" {
		t.Fatalf("expected admin theme dark, got %q", adminCat.Theme)
	}

	// Invalid theme falls back to dark
	req = httptest.NewRequest(http.MethodPut, "/api/user/theme", bytes.NewReader([]byte(`{"theme":"unknown"}`)))
	req.AddCookie(kidsCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var resp map[string]string
	_ = json.NewDecoder(rec.Body).Decode(&resp)
	if resp["theme"] != "dark" {
		t.Fatalf("expected fallback dark, got %q", resp["theme"])
	}
}
