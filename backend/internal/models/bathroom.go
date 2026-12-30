package models

import "time"

type Visibility string

const (
	VisibilityPrivate Visibility = "private"
	VisibilityFriends Visibility = "friends"
	VisibilityPublic  Visibility = "public"
)

// Bathroom represents a mapped restroom entry synced between client and server.
type Bathroom struct {
	ID          string     `json:"id"`
	Name        string     `json:"name"`
	Notes       string     `json:"notes,omitempty"`
	Lat         float64    `json:"lat"`
	Lng         float64    `json:"lng"`
	Rollos      int        `json:"rollos"`
	IsFree      bool       `json:"is_free"`
	HasPaper    bool       `json:"has_paper"`
	Cleanliness string     `json:"cleanliness"`
	Visibility  Visibility `json:"visibility"`
	CreatedBy   string     `json:"created_by"`
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
	DeletedAt   *time.Time `json:"deleted_at,omitempty"`
}
