package store

import (
	"context"
	"database/sql"
)

// Querier is the part of *sql.DB, *sql.Tx and *sql.Conn that AppendRows reads with.
type Querier interface {
	QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error)
}

// Scanner is one row, a *sql.Row or a *sql.Rows. It is an alias, so a
// scanX(interface{ Scan(...any) error }) (X, error) func is a scan for
// AppendRows as it is.
type Scanner = interface{ Scan(dest ...any) error }

// AppendRows runs query on q, scans each row with scan and appends it to dst.
// dst decides what no rows returns: nil stays nil (JSON null), []T{} stays
// empty (JSON []). Any error, the query's, a scan's or the iteration's,
// returns nil. The rows are closed before it returns, so the caller can query
// again on the same connection or transaction.
func AppendRows[T any](ctx context.Context, q Querier, dst []T, scan func(Scanner) (T, error), query string, args ...any) ([]T, error) {
	rows, err := q.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		v, err := scan(rows)
		if err != nil {
			return nil, err
		}
		dst = append(dst, v)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return dst, nil
}

// ScanString scans a one-column text row, such as a list of ids.
func ScanString(row Scanner) (string, error) {
	var s string
	err := row.Scan(&s)
	return s, err
}

// StringSet runs a one-column text query, such as a list of ids, and returns
// its values as a set: empty, not nil, for no rows, and nil on any error.
func StringSet(ctx context.Context, q Querier, query string, args ...any) (map[string]bool, error) {
	list, err := AppendRows(ctx, q, nil, ScanString, query, args...)
	if err != nil {
		return nil, err
	}
	set := make(map[string]bool, len(list))
	for _, s := range list {
		set[s] = true
	}
	return set, nil
}
