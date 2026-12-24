package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func TestConvertSRTToWebVTT(t *testing.T) {
	srt := "\ufeff1\r\n00:00:01,500 --> 00:00:03,250\r\nOlá mundo\r\n\r\n2\r\n00:00:04,000 --> 00:00:05,750\r\nSegunda linha\r\n"
	got := string(convertSRTToWebVTT([]byte(srt)))
	if !strings.HasPrefix(got, "WEBVTT\n\n") {
		t.Fatalf("expected WEBVTT header, got %q", got[:min(len(got), 20)])
	}
	if strings.Contains(got, ",") {
		t.Fatalf("expected commas in timestamps to be replaced, got %q", got)
	}
	if !strings.Contains(got, "00:00:01.500 --> 00:00:03.250") {
		t.Fatalf("expected converted timestamp, got %q", got)
	}
}

func TestFindExternalSubtitles(t *testing.T) {
	dir := t.TempDir()
	videoPath := filepath.Join(dir, "Matrix.mkv")
	for _, f := range []string{
		"Matrix.mkv",
		"Matrix.pt-BR.srt",
		"Matrix.en.vtt",
		"Outro.mp4",
		"Outro.es.srt",
	} {
		if err := os.WriteFile(filepath.Join(dir, f), []byte("data"), 0o644); err != nil {
			t.Fatal(err)
		}
	}

	subs := findExternalSubtitles(videoPath)
	if len(subs) != 2 {
		t.Fatalf("expected 2 subtitles for Matrix.mkv, got %d: %+v", len(subs), subs)
	}
	if subs[0].File != "Matrix.en.vtt" || subs[1].File != "Matrix.pt-BR.srt" {
		t.Fatalf("unexpected subtitle files: %+v", subs)
	}
	if !strings.Contains(subs[1].Label, "Português (BR)") {
		t.Fatalf("expected Portuguese (BR) label, got %q", subs[1].Label)
	}
}

func TestParseTracksFromProbe(t *testing.T) {
	probe := &ffprobeOutput{
		Format: ffprobeFormat{Duration: "123.45"},
		Streams: []ffprobeStream{
			{Index: 0, CodecType: "video", CodecName: "h264"},
			{Index: 1, CodecType: "audio", CodecName: "aac", Channels: 2, Disposition: map[string]int{"default": 1}, Tags: map[string]string{"language": "por", "title": "Dublado"}},
			{Index: 2, CodecType: "audio", CodecName: "ac3", Channels: 6, Tags: map[string]string{"language": "eng"}},
			{Index: 3, CodecType: "subtitle", CodecName: "subrip", Tags: map[string]string{"language": "por"}},
			{Index: 4, CodecType: "subtitle", CodecName: "hdmv_pgs_subtitle", Tags: map[string]string{"language": "eng"}},
		},
	}

	vcodec, dur, audio, subs := parseTracksFromProbe(probe)
	if vcodec != "h264" {
		t.Fatalf("expected h264, got %q", vcodec)
	}
	if dur != 123.45 {
		t.Fatalf("expected 123.45, got %v", dur)
	}
	if len(audio) != 2 {
		t.Fatalf("expected 2 audio tracks, got %d", len(audio))
	}
	if !audio[0].Compatible || audio[1].Compatible {
		t.Fatalf("unexpected compatibility flags: %+v", audio)
	}
	if audio[1].Index != 1 || audio[1].StreamIdx != 2 {
		t.Fatalf("unexpected audio indexes: %+v", audio[1])
	}
	if len(subs) != 2 {
		t.Fatalf("expected 2 subtitle tracks, got %d", len(subs))
	}
	if !subs[0].Supported || subs[1].Supported {
		t.Fatalf("unexpected subtitle support flags: %+v", subs)
	}
}

func TestMediaTracksAndExternalSubtitleEndpoints(t *testing.T) {
	srv, filmesRoot, _ := setupTestServer(t)
	handler := srv.routes()

	srtContent := "1\n00:00:01,000 --> 00:00:02,000\nTeste legenda\n"
	subFile := filepath.Join(filmesRoot, "acao/sub/Matrix.pt-BR.srt")
	if err := os.WriteFile(subFile, []byte(srtContent), 0o644); err != nil {
		t.Fatal(err)
	}

	mediaPath := "/media/filmes/acao/sub/Matrix.mkv"

	// Sem login -> 401
	req := httptest.NewRequest(http.MethodGet, "/api/media/tracks?path="+url.QueryEscape(mediaPath), nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", rec.Code)
	}

	// Usuário sem permissão para "filmes" -> 403
	kidsResp := doLogin(t, handler, "kids", "123", "")
	kidsCookie := kidsResp.Cookies()[0]
	req = httptest.NewRequest(http.MethodGet, "/api/media/tracks?path="+url.QueryEscape(mediaPath), nil)
	req.AddCookie(kidsCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for kids, got %d", rec.Code)
	}

	// Admin -> 200 com legenda externa
	adminResp := doLogin(t, handler, "admin", "123", "")
	adminCookie := adminResp.Cookies()[0]
	req = httptest.NewRequest(http.MethodGet, "/api/media/tracks?path="+url.QueryEscape(mediaPath), nil)
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 for admin, got %d", rec.Code)
	}
	var trResp MediaTracksResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &trResp); err != nil {
		t.Fatalf("invalid json: %v", err)
	}
	if len(trResp.Subtitles) != 1 || trResp.Subtitles[0].File != "Matrix.pt-BR.srt" {
		t.Fatalf("expected external subtitle, got %+v", trResp.Subtitles)
	}

	// Busca da legenda convertida para WebVTT
	subURL := "/api/media/subtitle?path=" + url.QueryEscape(mediaPath) + "&source=external&file=" + url.QueryEscape("Matrix.pt-BR.srt")
	req = httptest.NewRequest(http.MethodGet, subURL, nil)
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 subtitle, got %d", rec.Code)
	}
	if !strings.HasPrefix(rec.Header().Get("Content-Type"), "text/vtt") {
		t.Fatalf("expected text/vtt content-type, got %q", rec.Header().Get("Content-Type"))
	}
	if !strings.Contains(rec.Body.String(), "00:00:01.000 --> 00:00:02.000") {
		t.Fatalf("expected converted WebVTT body, got %q", rec.Body.String())
	}

	// Path traversal no parâmetro file -> 400
	badURL := "/api/media/subtitle?path=" + url.QueryEscape(mediaPath) + "&source=external&file=" + url.QueryEscape("../secret.srt")
	req = httptest.NewRequest(http.MethodGet, badURL, nil)
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for path traversal, got %d", rec.Code)
	}
}

func TestAdminSettingsDisableVideoTranscode(t *testing.T) {
	srv, _, _ := setupTestServer(t)
	handler := srv.routes()

	// Viewer não pode acessar /api/admin/settings -> 403
	kidsResp := doLogin(t, handler, "kids", "123", "")
	kidsCookie := kidsResp.Cookies()[0]
	req := httptest.NewRequest(http.MethodGet, "/api/admin/settings", nil)
	req.AddCookie(kidsCookie)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for viewer, got %d", rec.Code)
	}

	// Admin vê padrão false
	adminResp := doLogin(t, handler, "admin", "123", "")
	adminCookie := adminResp.Cookies()[0]
	req = httptest.NewRequest(http.MethodGet, "/api/admin/settings", nil)
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 GET settings, got %d", rec.Code)
	}
	var st AdminSettingsPayload
	if err := json.Unmarshal(rec.Body.Bytes(), &st); err != nil {
		t.Fatal(err)
	}
	if st.DisableVideoTranscode {
		t.Fatalf("expected default disable_video_transcode=false")
	}

	// Admin altera para true
	req = httptest.NewRequest(http.MethodPut, "/api/admin/settings", strings.NewReader(`{"disable_video_transcode":true}`))
	req.Header.Set("Content-Type", "application/json")
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 PUT settings, got %d", rec.Code)
	}
	if !srv.isVideoTranscodeDisabled() {
		t.Fatalf("expected disable_video_transcode to be true")
	}

	// /api/media/tracks reflete o valor
	req = httptest.NewRequest(http.MethodGet, "/api/media/tracks?path="+url.QueryEscape("/media/filmes/acao/sub/Matrix.mkv"), nil)
	req.AddCookie(adminCookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 tracks, got %d", rec.Code)
	}
	var tr MediaTracksResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &tr); err != nil {
		t.Fatal(err)
	}
	if !tr.DisableVideoTranscode {
		t.Fatalf("expected tracks response disable_video_transcode=true")
	}
}

func TestPickThumbnailTimestampAndEnsureThumbnail(t *testing.T) {
	if got := pickThumbnailTimestamp(0); got != 10.0 {
		t.Fatalf("expected 10.0 for unknown duration, got %v", got)
	}
	if got := pickThumbnailTimestamp(6.0); got != 3.0 {
		t.Fatalf("expected 3.0 for 6s video, got %v", got)
	}
	if got := pickThumbnailTimestamp(120.0); got != 12.0 {
		t.Fatalf("expected 12.0 for 120s video, got %v", got)
	}
	if got := pickThumbnailTimestamp(9000.0); got != 600.0 {
		t.Fatalf("expected cap 600.0 for long video, got %v", got)
	}

	srv, filmesRoot, _ := setupTestServer(t)
	realVideo := filepath.Join(filmesRoot, "SemCapa.mp4")
	cmd := exec.Command("ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "testsrc=duration=3:size=320x180:rate=10", "-c:v", "libx264", realVideo)
	if err := cmd.Run(); err != nil {
		t.Skipf("ffmpeg unavailable for thumbnail test: %v", err)
	}

	// Não deve sobrescrever capa já existente
	withCover := VideoItem{Title: "Com Capa", Path: "/media/filmes/SemCapa.mp4", Cover: "/metadata/123_poster.jpg", Duration: 3}
	if srv.ensureThumbnailForItem(&withCover) {
		t.Fatalf("expected existing cover not to be overwritten")
	}
	if withCover.Cover != "/metadata/123_poster.jpg" {
		t.Fatalf("cover changed unexpectedly: %q", withCover.Cover)
	}

	// Gera thumbnail quando não há capa
	item := VideoItem{Title: "Sem Capa", Path: "/media/filmes/SemCapa.mp4", Duration: 3}
	if !srv.ensureThumbnailForItem(&item) {
		t.Fatalf("expected thumbnail to be generated")
	}
	if !strings.HasPrefix(item.Cover, "/metadata/thumb_") || !strings.HasSuffix(item.Cover, ".jpg") {
		t.Fatalf("unexpected thumbnail cover URL: %q", item.Cover)
	}
	thumbFile := filepath.Join(srv.metadataDir, strings.TrimPrefix(item.Cover, "/metadata/"))
	info, err := os.Stat(thumbFile)
	if err != nil || info.Size() == 0 {
		t.Fatalf("expected non-empty thumbnail file at %s: %v", thumbFile, err)
	}
}
