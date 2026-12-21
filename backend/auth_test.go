package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func findCookie(cookies []*http.Cookie, name string) *http.Cookie {
	for _, c := range cookies {
		if c.Name == name {
			return c
		}
	}
	return nil
}

func TestSessionPersistenceAndExpiration(t *testing.T) {
	srv, _, cachePath := setupTestServer(t)
	handler := srv.routes()

	// Admin login should have ~24h cookie persistence and NOT set profile_sessions
	adminResp := doLogin(t, handler, "admin", "123", "")
	if adminResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 admin login, got %d", adminResp.StatusCode)
	}
	adminSess := findCookie(adminResp.Cookies(), sessionCookieName)
	if adminSess == nil {
		t.Fatalf("missing %s cookie", sessionCookieName)
	}
	if adminSess.MaxAge < int((23 * time.Hour).Seconds()) {
		t.Fatalf("expected admin cookie MaxAge >= 23h, got %d", adminSess.MaxAge)
	}
	if time.Until(adminSess.Expires) < 23*time.Hour {
		t.Fatalf("expected admin cookie Expires >= 23h from now, got %v", adminSess.Expires)
	}
	if ps := findCookie(adminResp.Cookies(), profileSessionsCookieName); ps != nil {
		t.Fatalf("admin login must not set %s cookie", profileSessionsCookieName)
	}

	// Sessions file must exist on disk
	if _, err := os.Stat(srv.sessionsPath); err != nil {
		t.Fatalf("expected sessions file at %s: %v", srv.sessionsPath, err)
	}

	// Simulate server restart by creating a new server pointing to same cache dir
	srv2 := newServer(srv.cfg, srv.frontendRoot, cachePath, srv.collections, srv.collectionOrder)
	srv2.loadSessions()
	handler2 := srv2.routes()

	req := httptest.NewRequest(http.MethodGet, "/api/catalog", nil)
	req.AddCookie(adminSess)
	rec := httptest.NewRecorder()
	handler2.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected admin session to survive restart, got %d", rec.Code)
	}

	// Expired session should be rejected
	srv2.sessionsMu.Lock()
	srv2.sessions["expired-tok"] = SessionEntry{
		User:      srv2.cfg.Users[0],
		ExpiresAt: time.Now().UTC().Add(-1 * time.Minute),
	}
	srv2.sessionsMu.Unlock()

	req = httptest.NewRequest(http.MethodGet, "/api/catalog", nil)
	req.AddCookie(&http.Cookie{Name: sessionCookieName, Value: "expired-tok"})
	rec = httptest.NewRecorder()
	handler2.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for expired session, got %d", rec.Code)
	}
}

func TestProfilesSelectorAndSecurity(t *testing.T) {
	srv, _, _ := setupTestServer(t)
	srv.configPath = filepath.Join(t.TempDir(), "config.json")
	srv.cfg.Users = []User{
		{Username: "admin", Password: "123", Role: "admin", ShowInProfiles: true, Collections: []string{"filmes", "infantil"}},
		{Username: "kids", Password: "123", Role: "viewer", ShowInProfiles: true, Collections: []string{"infantil"}},
		{Username: "maria", Password: "456", Role: "viewer", ShowInProfiles: true, Collections: []string{"filmes"}},
		{Username: "privado", Password: "789", Role: "viewer", ShowInProfiles: false, Collections: []string{"filmes"}},
	}
	handler := srv.routes()

	// 1) Initial GET /api/profiles: only kids and maria appear, never admin or privado
	req := httptest.NewRequest(http.MethodGet, "/api/profiles", nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 profiles, got %d", rec.Code)
	}
	var pResp ProfilesResponse
	if err := json.NewDecoder(rec.Body).Decode(&pResp); err != nil {
		t.Fatal(err)
	}
	if len(pResp.Profiles) != 2 {
		t.Fatalf("expected 2 selectable profiles, got %+v", pResp.Profiles)
	}
	for _, p := range pResp.Profiles {
		if p.Username == "admin" || p.Username == "privado" {
			t.Fatalf("profile %q must not appear", p.Username)
		}
		if p.HasSession {
			t.Fatalf("expected has_session=false initially for %q", p.Username)
		}
	}

	// 2) Selecting admin must ALWAYS return 403
	body, _ := json.Marshal(SelectProfileRequest{Username: "admin"})
	req = httptest.NewRequest(http.MethodPost, "/api/profiles/select", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 selecting admin profile, got %d", rec.Code)
	}

	// 3) Selecting viewer without session on device returns 401
	body, _ = json.Marshal(SelectProfileRequest{Username: "kids"})
	req = httptest.NewRequest(http.MethodPost, "/api/profiles/select", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 selecting viewer without session, got %d", rec.Code)
	}

	// 4) Login as kids, then login as maria passing kids' profile_sessions cookie
	kidsLogin := doLogin(t, handler, "kids", "123", "")
	if kidsLogin.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 kids login, got %d", kidsLogin.StatusCode)
	}
	profileCookie1 := findCookie(kidsLogin.Cookies(), profileSessionsCookieName)
	if profileCookie1 == nil {
		t.Fatalf("expected %s cookie after viewer login", profileSessionsCookieName)
	}

	mariaBody, _ := json.Marshal(map[string]string{"username": "maria", "password": "456"})
	req = httptest.NewRequest(http.MethodPost, "/api/login", bytes.NewReader(mariaBody))
	req.Header.Set("Content-Type", "application/json")
	req.AddCookie(profileCookie1)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 maria login, got %d", rec.Code)
	}
	mariaRes := rec.Result()
	profileCookie2 := findCookie(mariaRes.Cookies(), profileSessionsCookieName)
	if profileCookie2 == nil {
		t.Fatalf("expected updated %s cookie", profileSessionsCookieName)
	}

	// 5) GET /api/profiles with device cookie reports has_session=true for both kids and maria
	req = httptest.NewRequest(http.MethodGet, "/api/profiles", nil)
	req.AddCookie(profileCookie2)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	pResp = ProfilesResponse{}
	if err := json.NewDecoder(rec.Body).Decode(&pResp); err != nil {
		t.Fatal(err)
	}
	for _, p := range pResp.Profiles {
		if !p.HasSession {
			t.Fatalf("expected has_session=true for %q", p.Username)
		}
	}

	// 6) Direct select of kids succeeds and sets session_token for kids
	body, _ = json.Marshal(SelectProfileRequest{Username: "kids"})
	req = httptest.NewRequest(http.MethodPost, "/api/profiles/select", bytes.NewReader(body))
	req.AddCookie(profileCookie2)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 selecting kids with valid device session, got %d: %s", rec.Code, rec.Body.String())
	}
	selectedSess := findCookie(rec.Result().Cookies(), sessionCookieName)
	if selectedSess == nil {
		t.Fatalf("expected %s cookie after profile select", sessionCookieName)
	}

	// Catalog should now be for kids
	req = httptest.NewRequest(http.MethodGet, "/api/catalog", nil)
	req.AddCookie(selectedSess)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	var cat CatalogResponse
	if err := json.NewDecoder(rec.Body).Decode(&cat); err != nil {
		t.Fatal(err)
	}
	if cat.Username != "kids" {
		t.Fatalf("expected catalog for kids, got %q", cat.Username)
	}

	// 7) Logout revokes kids session and removes it from profile_sessions
	req = httptest.NewRequest(http.MethodPost, "/api/logout", nil)
	req.AddCookie(selectedSess)
	req.AddCookie(profileCookie2)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 logout, got %d", rec.Code)
	}
	profileCookieAfterLogout := findCookie(rec.Result().Cookies(), profileSessionsCookieName)
	req = httptest.NewRequest(http.MethodGet, "/api/profiles", nil)
	if profileCookieAfterLogout != nil {
		req.AddCookie(profileCookieAfterLogout)
	}
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	pResp = ProfilesResponse{}
	if err := json.NewDecoder(rec.Body).Decode(&pResp); err != nil {
		t.Fatal(err)
	}
	for _, p := range pResp.Profiles {
		if p.Username == "kids" && p.HasSession {
			t.Fatalf("expected kids has_session=false after logout")
		}
		if p.Username == "maria" && !p.HasSession {
			t.Fatalf("expected maria has_session=true to remain after kids logout")
		}
	}

	// 8) Admin API forces show_in_profiles=false when creating/updating admin user
	adminLogin := doLogin(t, handler, "admin", "123", "")
	adminSess := findCookie(adminLogin.Cookies(), sessionCookieName)
	createAdminBody := `{"username":"admin2","password":"abc","role":"admin","show_in_profiles":true,"collections":["filmes"]}`
	req = httptest.NewRequest(http.MethodPost, "/api/admin/users", bytes.NewBufferString(createAdminBody))
	req.AddCookie(adminSess)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201 creating admin2, got %d: %s", rec.Code, rec.Body.String())
	}
	var created PublicUser
	if err := json.NewDecoder(rec.Body).Decode(&created); err != nil {
		t.Fatal(err)
	}
	if created.ShowInProfiles {
		t.Fatalf("expected show_in_profiles=false for admin user")
	}
}
