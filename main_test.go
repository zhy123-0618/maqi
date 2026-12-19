package main

import (
	"net/http/httptest"
	"strings"
	"testing"
)

func TestLocalInterface(t *testing.T) {
	for _, test := range []struct {
		method, link string
		status       int
		contains     string
	}{
		{"GET", url, 200, "班服收码助手"},
		{"GET", url + "alive", 200, health},
		{"GET", url + "private.txt", 404, ""},
		{"GET", url + "?q=1", 403, ""},
		{"POST", url, 403, ""},
		{"GET", "http://example.invalid/", 403, ""},
	} {
		w := httptest.NewRecorder()
		r := httptest.NewRequest(test.method, test.link, nil)
		serve(w, r)
		if w.Code != test.status || !strings.Contains(w.Body.String(), test.contains) {
			t.Errorf("%s %s got %d", test.method, test.link, w.Code)
		}
	}
}
