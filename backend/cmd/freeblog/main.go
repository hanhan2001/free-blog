package main

import (
	"net/http"

	"github.com/go-spring/spring-core/gs"
)

type App struct {
}

func (a *App) Hello(w http.ResponseWriter, r *http.Request) {
	w.Write([]byte("World"))
}

func main() {
	gs.Object(&App{})

	http.HandleFunc("/bedworld", func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte("Jetty"))
	})

	gs.Provide(func(a *App) *http.ServeMux {
		http.HandleFunc("/hello", a.Hello)
		return http.DefaultServeMux
	})

	gs.Run()
}
