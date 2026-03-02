package adapters

import (
	"net/http"

	"github.com/yourusername/recovery404/core"
)

// Recovery404Handler returns an http.Handler that recovers 404s.
// Use as a fallback handler or wrap your existing mux.
//
//	mux := http.NewServeMux()
//	mux.Handle("/", Recovery404Handler(sitemap, config, mux))
func Recovery404Handler(
	sitemap []core.SitemapEntry,
	config core.Config,
	upstream http.Handler,
) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Try upstream first via a response recorder
		rec := &responseRecorder{ResponseWriter: w, statusCode: 200}
		upstream.ServeHTTP(rec, r)

		// If upstream handled it, we're done
		if rec.statusCode != http.StatusNotFound {
			return
		}

		// Upstream returned 404 — activate recovery
		action := core.HandleRecovery(r.Context(), r.URL.Path, sitemap, config)

		switch action.Type {
		case "redirect":
			http.Redirect(w, r, action.URL, action.Status)
		default:
			w.Header().Set("X-Recovery-Reason", action.Reasoning)
			w.WriteHeader(http.StatusNotFound)
			w.Write([]byte("<html><body><h1>Page not found</h1></body></html>"))
		}
	})
}

// Recovery404Fallback returns a simple handler for use as a catch-all.
// Mount this after all your real routes.
func Recovery404Fallback(
	sitemap []core.SitemapEntry,
	config core.Config,
	onRecovery core.OnRecovery,
) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		action := core.HandleRecovery(r.Context(), r.URL.Path, sitemap, config)

		if onRecovery != nil {
			onRecovery(r.URL.Path, action)
		}

		switch action.Type {
		case "redirect":
			http.Redirect(w, r, action.URL, action.Status)
		default:
			w.Header().Set("X-Recovery-Reason", action.Reasoning)
			w.WriteHeader(http.StatusNotFound)
			w.Write([]byte("<html><body><h1>Page not found</h1></body></html>"))
		}
	}
}

type responseRecorder struct {
	http.ResponseWriter
	statusCode int
	written    bool
}

func (r *responseRecorder) WriteHeader(code int) {
	r.statusCode = code
	if code != http.StatusNotFound {
		r.ResponseWriter.WriteHeader(code)
		r.written = true
	}
}

func (r *responseRecorder) Write(b []byte) (int, error) {
	if !r.written && r.statusCode == http.StatusNotFound {
		return len(b), nil // swallow 404 body
	}
	return r.ResponseWriter.Write(b)
}
