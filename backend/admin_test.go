package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
)

func TestRolesAndAdminEndpoints(t *testing.T) {
	srv, _, _ := setupTestServer(t)
	srv.configPath = filepath.Join(t.TempDir(), "config.json")
	srv.tmdb = newTMDBClient("fake-token")
	handler := srv.routes()

	// Viewer login
	viewerResp := doLogin(t, handler, "kids", "123", "")
	if viewerResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 viewer login, got %d", viewerResp.StatusCode)
	}
	viewerCookie := viewerResp.Cookies()[0]

	// Viewer catalog includes role=viewer
	req := httptest.NewRequest(http.MethodGet, "/api/catalog", nil)
	req.AddCookie(viewerCookie)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 catalog, got %d", rec.Code)
	}
	var cat CatalogResponse
	if err := json.NewDecoder(rec.Body).Decode(&cat); err != nil {
		t.Fatal(err)
	}
	if cat.Role != "viewer" {
		t.Fatalf("expected role=viewer, got %q", cat.Role)
	}

	// Viewer forbidden on admin/rescan/tmdb endpoints
	forbiddenReqs := []struct {
		method string
		path   string
		body   string
	}{
		{http.MethodPost, "/api/rescan", ""},
		{http.MethodPost, "/api/metadata/enrich", ""},
		{http.MethodGet, "/api/metadata/search?q=matrix", ""},
		{http.MethodPost, "/api/metadata/select", `{"collection":"infantil","path":"/media/infantil/x.mp4"}`},
		{http.MethodGet, "/api/admin/users", ""},
		{http.MethodPost, "/api/admin/users", `{"username":"x","password":"y","role":"viewer"}`},
	}
	for _, fr := range forbiddenReqs {
		r := httptest.NewRequest(fr.method, fr.path, bytes.NewBufferString(fr.body))
		r.AddCookie(viewerCookie)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != http.StatusForbidden {
			t.Errorf("expected 403 for viewer on %s %s, got %d", fr.method, fr.path, w.Code)
		}
	}

	// Admin login
	adminResp := doLogin(t, handler, "admin", "123", "")
	if adminResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 admin login, got %d", adminResp.StatusCode)
	}
	adminCookie := adminResp.Cookies()[0]

	// Admin cannot demote or delete the only admin
	demoteBody := `{"username":"admin","role":"viewer"}`
	req = httptest.NewRequest(http.MethodPut, "/api/admin/users/admin", bytes.NewBufferString(demoteBody))
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 demoting last admin, got %d", rec.Code)
	}

	req = httptest.NewRequest(http.MethodDelete, "/api/admin/users/admin", nil)
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 deleting last admin, got %d", rec.Code)
	}

	// Admin updates own username and password and session stays valid
	renameBody := `{"username":"superadmin","password":"456"}`
	req = httptest.NewRequest(http.MethodPut, "/api/admin/users/admin", bytes.NewBufferString(renameBody))
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 renaming admin, got %d: %s", rec.Code, rec.Body.String())
	}

	// Old session should now reflect superadmin
	req = httptest.NewRequest(http.MethodGet, "/api/admin/users", nil)
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 listing users after self rename, got %d", rec.Code)
	}
	var list AdminUsersResponse
	if err := json.NewDecoder(rec.Body).Decode(&list); err != nil {
		t.Fatal(err)
	}
	if list.CurrentUsername != "superadmin" {
		t.Fatalf("expected current_username=superadmin, got %q", list.CurrentUsername)
	}

	// Admin creates a new viewer and deletes it
	createBody := `{"username":"maria","password":"abc","role":"viewer","collections":["filmes"]}`
	req = httptest.NewRequest(http.MethodPost, "/api/admin/users", bytes.NewBufferString(createBody))
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201 creating user, got %d: %s", rec.Code, rec.Body.String())
	}

	req = httptest.NewRequest(http.MethodDelete, "/api/admin/users/maria", nil)
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 deleting user, got %d", rec.Code)
	}

	// Viewer forbidden on collection admin endpoints
	for _, fr := range []struct {
		method string
		path   string
		body   string
	}{
		{http.MethodGet, "/api/admin/collections", ""},
		{http.MethodPost, "/api/admin/collections", `{"name":"series","path":"/tmp"}`},
		{http.MethodDelete, "/api/admin/collections/filmes", ""},
	} {
		r := httptest.NewRequest(fr.method, fr.path, bytes.NewBufferString(fr.body))
		r.AddCookie(viewerCookie)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != http.StatusForbidden {
			t.Errorf("expected 403 for viewer on %s %s, got %d", fr.method, fr.path, w.Code)
		}
	}

	// Admin lists, creates, renames, and deletes a collection
	newColDir := t.TempDir()
	req = httptest.NewRequest(http.MethodPost, "/api/admin/collections", bytes.NewBufferString(`{"name":"series","path":"`+newColDir+`"}`))
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201 creating collection, got %d: %s", rec.Code, rec.Body.String())
	}

	// Rename collection series -> animes
	req = httptest.NewRequest(http.MethodPut, "/api/admin/collections/series", bytes.NewBufferString(`{"name":"animes","path":"`+newColDir+`"}`))
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 renaming collection, got %d: %s", rec.Code, rec.Body.String())
	}

	// Verify GET returns animes
	req = httptest.NewRequest(http.MethodGet, "/api/admin/collections", nil)
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 listing collections, got %d", rec.Code)
	}
	var colsResp AdminCollectionsResponse
	if err := json.NewDecoder(rec.Body).Decode(&colsResp); err != nil {
		t.Fatal(err)
	}
	foundAnimes := false
	for _, c := range colsResp.Collections {
		if c.Name == "animes" {
			foundAnimes = true
		}
	}
	if !foundAnimes {
		t.Fatalf("expected 'animes' in collections list, got %+v", colsResp.Collections)
	}

	// Delete animes
	req = httptest.NewRequest(http.MethodDelete, "/api/admin/collections/animes", nil)
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 deleting collection, got %d: %s", rec.Code, rec.Body.String())
	}
}
