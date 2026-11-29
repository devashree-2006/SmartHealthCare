export default function DataTable({
  columns = [],
  rows = [],
  rowKey,
  loading = false,
  loadingText = "Loading records...",
  emptyTitle = "No records found",
  emptyMessage = "Try adjusting your search or filter.",
}) {
  return (
    <div className="cs-table-wrap">
      <table className="cs-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key || column.label}>{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td colSpan={columns.length} className="cs-table__state">
                {loadingText}
              </td>
            </tr>
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="cs-table__state">
                <strong>{emptyTitle}</strong>
                {emptyMessage && <p>{emptyMessage}</p>}
              </td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr key={rowKey ? rowKey(row, index) : row._id || row.id || index}>
                {columns.map((column) => (
                  <td key={column.key || column.label}>
                    {column.render ? column.render(row) : row[column.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
