package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestIsBrowserCompatible(t *testing.T) {
	cases := []struct {
		ext   string
		codec string
		want  bool
	}{
		{".mp4", "h264", true},
		{".mkv", "h264", true},
		{".webm", "vp9", true},
		{".mkv", "hevc", false},
		{".avi", "mpeg4", false},
		{".avi", "h264", false},
		{".avi", "", false},
		{".mp4", "mpeg4", false},
	}
	for _, tc := range cases {
		if got := isBrowserCompatible(tc.ext, tc.codec); got != tc.want {
			t.Errorf("isBrowserCompatible(%q, %q) = %v, want %v", tc.ext, tc.codec, got, tc.want)
		}
	}
}

func TestAdminConvertAndBackupEndpoints(t *testing.T) {
	srv, _, _ := setupTestServer(t)
	handler := srv.routes()

	backupDir := filepath.Join(srv.backupsRootDir(), "filmes", "acao", "sub")
	if err := os.MkdirAll(backupDir, 0o755); err != nil {
		t.Fatal(err)
	}
	backupFile := filepath.Join(backupDir, "Matrix.mkv")
	if err := os.WriteFile(backupFile, []byte("original-data"), 0o644); err != nil {
		t.Fatal(err)
	}

	mediaPath := "/media/filmes/acao/sub/Matrix.mkv"
	srv.updateCatalogItem(mediaPath, func(it *VideoItem) {
		it.BackupPath = backupFile
		it.BackupSize = 13
		it.ConversionStatus = "done"
	})

	// Viewer recebe 403 nos endpoints admin
	kidsResp := doLogin(t, handler, "kids", "123", "")
	kidsCookie := kidsResp.Cookies()[0]
	req := httptest.NewRequest(http.MethodPost, "/api/admin/media/convert", strings.NewReader(`{"path":"`+mediaPath+`"}`))
	req.AddCookie(kidsCookie)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for viewer on convert, got %d", rec.Code)
	}

	req = httptest.NewRequest(http.MethodDelete, "/api/admin/media/backup", strings.NewReader(`{"path":"`+mediaPath+`"}`))
	req.AddCookie(kidsCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for viewer on backup delete, got %d", rec.Code)
	}

	// Admin consegue apagar backup e limpa campos do catálogo
	adminResp := doLogin(t, handler, "admin", "123", "")
	adminCookie := adminResp.Cookies()[0]

	req = httptest.NewRequest(http.MethodDelete, "/api/admin/media/backup", strings.NewReader(`{"path":"`+mediaPath+`"}`))
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 deleting backup, got %d (%s)", rec.Code, rec.Body.String())
	}
	if _, err := os.Stat(backupFile); !os.IsNotExist(err) {
		t.Fatalf("expected backup file to be deleted")
	}

	// Verifica catálogo do admin sem backup_path
	req = httptest.NewRequest(http.MethodGet, "/api/catalog", nil)
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	var cat CatalogResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &cat); err != nil {
		t.Fatal(err)
	}
	found := false
	for _, c := range cat.Collections {
		for _, it := range c.Items {
			if it.Path == mediaPath {
				found = true
				if it.BackupPath != "" || it.ConversionStatus != "" {
					t.Fatalf("expected cleared backup fields, got %+v", it)
				}
			}
		}
	}
	if !found {
		t.Fatalf("expected item %s in catalog", mediaPath)
	}
}

func TestComputeProgressFromValuesAndEndpoint(t *testing.T) {
	p := computeProgressFromValues(1000, 250_000_000, "2.0x")
	if p.Phase != "converting" {
		t.Fatalf("expected phase converting, got %q", p.Phase)
	}
	if p.Percent != 25.0 {
		t.Fatalf("expected 25.0%%, got %v", p.Percent)
	}
	if p.ETASeconds != 375 {
		t.Fatalf("expected ETA 375s, got %d", p.ETASeconds)
	}

	srv, _, _ := setupTestServer(t)
	handler := srv.routes()
	srv.setConversionProgress("/media/filmes/acao/sub/Matrix.mkv", p)

	// Viewer recebe 403
	kidsResp := doLogin(t, handler, "kids", "123", "")
	kidsCookie := kidsResp.Cookies()[0]
	req := httptest.NewRequest(http.MethodGet, "/api/admin/media/progress", nil)
	req.AddCookie(kidsCookie)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for viewer on progress, got %d", rec.Code)
	}

	// Admin recebe 200 com o progresso
	adminResp := doLogin(t, handler, "admin", "123", "")
	adminCookie := adminResp.Cookies()[0]
	req = httptest.NewRequest(http.MethodGet, "/api/admin/media/progress", nil)
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 on progress, got %d", rec.Code)
	}
	var resp struct {
		Progress map[string]ConversionProgress `json:"progress"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatal(err)
	}
	got, ok := resp.Progress["/media/filmes/acao/sub/Matrix.mkv"]
	if !ok || got.Percent != 25.0 {
		t.Fatalf("unexpected progress response: %+v", resp.Progress)
	}
}
