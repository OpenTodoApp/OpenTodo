package store

import (
	"context"
	"database/sql"
)

// Querier is the part of *sql.DB, *sql.Tx and *sql.Conn that AppendRows reads with.
type Querier interface {
	QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error)
}

// AppendRows runs query on q, scans each row into a new T and appends it to
// dst. dst decides what no rows returns: nil stays nil (JSON null), []T{}
// stays empty (JSON []). The rows are closed before it returns, so the caller
// can query again on the same connection or transaction.
func AppendRows[T any](ctx context.Context, q Querier, dst []T, scan func(*sql.Rows, *T) error, query string, args ...any) ([]T, error) {
	rows, err := q.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var v T
		if err := scan(rows, &v); err != nil {
			return nil, err
		}
		dst = append(dst, v)
	}
	return dst, rows.Err()
}

// ScanString is the scan of a one-column text row, such as a list of ids.
func ScanString(rows *sql.Rows, s *string) error { return rows.Scan(s) }
