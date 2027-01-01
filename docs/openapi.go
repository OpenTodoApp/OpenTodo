// Package docs holds the files of this folder that the server embeds.
package docs

import _ "embed"

// OpenAPI is the description of the v1 REST API, which
// TestOpenAPIDescription in internal/httpapi writes (openapi-description).
//
//go:embed openapi.json
var OpenAPI []byte
