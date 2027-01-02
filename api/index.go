// Package handler exposes the Vercel Serverless Function entrypoint.
//
// Vercel rewrites every /api/* request to this file (see vercel.json), keeping
// the original URL path. There is deliberately no http.ListenAndServe here:
// the platform invokes Handler directly for each request.
package handler

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"

	"osn-lms/internal/db"
	"osn-lms/internal/handlers"
	"osn-lms/internal/httpx"
	authmw "osn-lms/internal/middleware"
	"osn-lms/internal/store"
)

const (
	// tokenTTL is intentionally moderate: the middleware re-checks the
	// database on every request, so status/role changes apply immediately.
	tokenTTL       = 7 * 24 * time.Hour
	tokenMinLen    = 16
	initTimeout    = 10 * time.Second
	requestTimeout = 30 * time.Second
)

var (
	appOnce sync.Once
	app     http.Handler
	appErr  error
)

// Handler is the Vercel Serverless Function entrypoint.
func Handler(w http.ResponseWriter, r *http.Request) {
	appOnce.Do(func() {
		app, appErr = newRouter()
	})
	if appErr != nil {
		log.Printf("api: initialization failed: %v", appErr)
		httpx.WriteError(w, http.StatusInternalServerError, "Server belum siap. Coba beberapa saat lagi.")
		return
	}
	app.ServeHTTP(w, r)
}

func newRouter() (http.Handler, error) {
	secret := os.Getenv("JWT_SECRET")
	if len(secret) < tokenMinLen {
		return nil, errors.New("JWT_SECRET is missing or shorter than 16 characters")
	}

	ctx, cancel := context.WithTimeout(context.Background(), initTimeout)
	defer cancel()

	pool, err := db.Connect(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		return nil, err
	}

	users := store.NewUserStore(pool)
	students := store.NewStudentStore(pool)
	schools := store.NewSchoolStore(pool)
	curriculum := store.NewCurriculumStore(pool)
	learning := store.NewLearningStore(pool)

	authHandler := handlers.NewAuthHandler(users, []byte(secret), tokenTTL)
	adminHandler := handlers.NewAdminHandler(students, schools)
	studentHandler := handlers.NewStudentHandler(users, students, schools, curriculum)
	curriculumHandler := handlers.NewCurriculumHandler(curriculum)
	learningHandler := handlers.NewLearningHandler(learning)
	uploadHandler := handlers.NewUploadHandler(os.Getenv("SUPABASE_URL"), os.Getenv("SUPABASE_SERVICE_ROLE_KEY"))

	r := chi.NewRouter()
	r.Use(chimw.RequestID)
	r.Use(chimw.RealIP)
	r.Use(chimw.Recoverer)
	r.Use(authmw.Timeout(requestTimeout))

	r.Route("/api", func(api chi.Router) {
		api.NotFound(func(w http.ResponseWriter, _ *http.Request) {
			httpx.WriteError(w, http.StatusNotFound, "Endpoint tidak ditemukan.")
		})
		api.MethodNotAllowed(func(w http.ResponseWriter, _ *http.Request) {
			httpx.WriteError(w, http.StatusMethodNotAllowed, "Method tidak diizinkan.")
		})

		// Public: only exposes active school names for the onboarding dropdown.
		api.Get("/schools/public", studentHandler.PublicSchools)

		api.Post("/auth/register", authHandler.Register)
		api.Post("/auth/login", authHandler.Login)

		api.Group(func(protected chi.Router) {
			protected.Use(authmw.Authenticate(users, []byte(secret)))
			protected.Get("/auth/me", authHandler.Me)
			protected.Post("/upload", uploadHandler.Upload)

			protected.Group(func(student chi.Router) {
				student.Use(authmw.RequireRole("student"))
				student.Post("/student/onboarding", studentHandler.Onboarding)
				student.Put("/student/profile", studentHandler.UpdateProfile)
				student.Get("/student/leaderboard", studentHandler.Leaderboard)
				student.Get("/student/tree", studentHandler.Tree)
				student.Get("/student/lessons/{id}", learningHandler.GetLesson)
				student.Post("/student/lessons/{id}/unlock-hint", learningHandler.UnlockHint)
				student.Post("/student/lessons/{id}/submit", learningHandler.Submit)
				student.Post("/student/lessons/{id}/complete", learningHandler.Complete)
			})

			protected.Group(func(admin chi.Router) {
				admin.Use(authmw.RequireRole("admin"))
				admin.Get("/admin/students", adminHandler.ListStudents)
				admin.Patch("/admin/students/{id}/status", adminHandler.UpdateStatus)
				admin.Patch("/admin/students/{id}/school", adminHandler.UpdateSchool)
				admin.Patch("/admin/students/{id}/credentials", adminHandler.UpdateCredentials)

				admin.Get("/admin/schools", curriculumHandler.ListSchools)
				admin.Post("/admin/schools", curriculumHandler.CreateSchool)
				admin.Put("/admin/schools/{id}", curriculumHandler.UpdateSchool)
				admin.Delete("/admin/schools/{id}", curriculumHandler.DeleteSchool)
				admin.Patch("/admin/schools/reorder", curriculumHandler.ReorderSchools)

				admin.Get("/admin/categories", curriculumHandler.ListCategories)
				admin.Post("/admin/categories", curriculumHandler.CreateCategory)
				admin.Put("/admin/categories/{id}", curriculumHandler.UpdateCategory)
				admin.Delete("/admin/categories/{id}", curriculumHandler.DeleteCategory)
				admin.Patch("/admin/categories/reorder", curriculumHandler.ReorderCategories)

				admin.Get("/admin/subcategories", curriculumHandler.ListSubcategories)
				admin.Post("/admin/subcategories", curriculumHandler.CreateSubcategory)
				admin.Put("/admin/subcategories/{id}", curriculumHandler.UpdateSubcategory)
				admin.Delete("/admin/subcategories/{id}", curriculumHandler.DeleteSubcategory)
				admin.Patch("/admin/subcategories/reorder", curriculumHandler.ReorderSubcategories)

				admin.Get("/admin/lessons", curriculumHandler.ListLessons)
				admin.Get("/admin/lessons/{id}", curriculumHandler.GetLesson)
				admin.Post("/admin/lessons", curriculumHandler.CreateLesson)
				admin.Put("/admin/lessons/{id}", curriculumHandler.UpdateLesson)
				admin.Delete("/admin/lessons/{id}", curriculumHandler.DeleteLesson)
				admin.Patch("/admin/lessons/reorder", curriculumHandler.ReorderLessons)
				admin.Patch("/admin/lessons/{id}/autosave", curriculumHandler.AutosaveLesson)

				admin.Post("/admin/duplicate", curriculumHandler.DuplicateContent)
			})
		})
	})

	r.NotFound(func(w http.ResponseWriter, _ *http.Request) {
		httpx.WriteError(w, http.StatusNotFound, "Endpoint tidak ditemukan.")
	})

	return r, nil
}
