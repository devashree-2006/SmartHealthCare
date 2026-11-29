import { useCallback, useEffect, useMemo, useState } from "react";
import PageHeader from "../../components/PageHeader";
import AlertBox from "../../components/AlertBox";
import {
  MapPinIcon,
  NavigationIcon,
  RefreshIcon,
  SearchIcon,
} from "../../components/Icons";
import { getDepartments } from "../../services/careSyncApi";

const CATEGORIES = ["All", "Clinical", "Emergency", "Diagnostics", "Services", "Inpatient"];

export default function IndoorNavigation() {
  const [departments, setDepartments] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [accessibleOnly, setAccessibleOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getDepartments();
      const list = Array.isArray(data) ? data : [];
      setDepartments(list);
      setSelectedId((prev) => prev || list[0]?._id || null);
    } catch (err) {
      setError(err.message || "Unable to load hospital directory.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    getDepartments()
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data) ? data : [];
        setDepartments(list);
        setSelectedId((prev) => prev || list[0]?._id || null);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || "Unable to load hospital directory.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredDepartments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return departments.filter((dept) => {
      const matchesCat = category === "All" || dept.category === category;
      const matchesAcc = !accessibleOnly || dept.accessible;
      const matchesSearch =
        !q ||
        `${dept.name} ${dept.code} ${dept.floor} ${dept.roomCode} ${dept.description}`
          .toLowerCase()
          .includes(q);
      return matchesCat && matchesAcc && matchesSearch;
    });
  }, [departments, search, category, accessibleOnly]);

  const selectedDepartment =
    filteredDepartments.find((d) => d._id === selectedId) ||
    filteredDepartments[0] ||
    null;

  return (
    <div className="cs-stack">
      <PageHeader
        eyebrow="PATIENT PORTAL · WAYFINDING"
        title="Indoor Hospital Navigation"
        subtitle="Explore CareSync departments, floor locations, wheelchair access, and step-by-step walking directions."
        actions={
          <button
            type="button"
            className="cs-btn cs-btn--secondary"
            onClick={loadDepartments}
            disabled={loading}
          >
            <RefreshIcon size={16} />
            <span>{loading ? "Loading..." : "Refresh Map"}</span>
          </button>
        }
      />

      {error && (
        <AlertBox
          tone="danger"
          message={error}
          actionLabel="Retry"
          onAction={loadDepartments}
        />
      )}

      <section className="cs-panel">
        <div className="cs-toolbar">
          <div className="cs-search-wrap">
            <SearchIcon size={16} />
            <input
              type="search"
              className="cs-input"
              placeholder="Search department, floor, or room number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <input
              type="checkbox"
              checked={accessibleOnly}
              onChange={(e) => setAccessibleOnly(e.target.checked)}
            />
            <span>Wheelchair accessible only</span>
          </label>
        </div>

        <div className="cs-filter-pills" style={{ marginTop: 12 }}>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`cs-filter-pill ${category === cat ? "is-active" : ""}`}
              onClick={() => setCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </section>

      {loading ? (
        <section className="cs-panel">
          <p className="cs-muted">Loading hospital departments...</p>
        </section>
      ) : filteredDepartments.length === 0 ? (
        <section className="cs-panel">
          <div className="cs-empty-state">
            <strong>No departments match your filter</strong>
            <p>Try selecting "All" categories or clearing your search term.</p>
          </div>
        </section>
      ) : (
        <div className="cs-grid-split">
          <section className="cs-panel">
            <div className="cs-panel__header">
              <div>
                <h2>Departments ({filteredDepartments.length})</h2>
                <p>Select a destination for turn-by-turn directions.</p>
              </div>
              <MapPinIcon size={18} />
            </div>

            <div className="cs-stack">
              {filteredDepartments.map((dept) => {
                const isSelected = selectedDepartment?._id === dept._id;
                return (
                  <button
                    key={dept._id}
                    type="button"
                    className={`cs-list-card ${isSelected ? "is-selected" : ""}`}
                    style={{
                      textAlign: "left",
                      cursor: "pointer",
                      borderColor: isSelected ? "var(--cs-primary, #0f766e)" : undefined,
                    }}
                    onClick={() => setSelectedId(dept._id)}
                  >
                    <div className="cs-list-card__top">
                      <div>
                        <strong>{dept.name}</strong>
                        <p className="cs-muted">
                          {dept.floor}
                          {dept.roomCode ? ` · Room ${dept.roomCode}` : ""}
                        </p>
                      </div>
                      <span className="cs-badge cs-badge--info">{dept.category}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {selectedDepartment && (
            <aside className="cs-panel">
              <div className="cs-panel__header">
                <div>
                  <span className="cs-eyebrow">{selectedDepartment.code}</span>
                  <h2>{selectedDepartment.name}</h2>
                  <p>{selectedDepartment.description || "Hospital department"}</p>
                </div>
                <NavigationIcon size={18} />
              </div>

              <div className="cs-detail-list">
                <div>
                  <span>Floor</span>
                  <strong>{selectedDepartment.floor}</strong>
                </div>
                <div>
                  <span>Room / Wing</span>
                  <strong>{selectedDepartment.roomCode || "Main Reception Desk"}</strong>
                </div>
                <div>
                  <span>Wheelchair Access</span>
                  <strong>
                    {selectedDepartment.accessible
                      ? "Elevator & Ramp Accessible"
                      : "Stairs Required"}
                  </strong>
                </div>
                {selectedDepartment.headDoctorId?.name && (
                  <div>
                    <span>Department Lead</span>
                    <strong>{selectedDepartment.headDoctorId.name}</strong>
                  </div>
                )}
              </div>

              <div style={{ marginTop: 18 }}>
                <strong>Step-by-Step Directions from Main Entrance</strong>
                {selectedDepartment.directions?.length > 0 ? (
                  <ol style={{ marginTop: 10, paddingLeft: 20, display: "grid", gap: 8 }}>
                    {selectedDepartment.directions.map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ol>
                ) : (
                  <p className="cs-muted" style={{ marginTop: 8 }}>
                    Proceed to {selectedDepartment.floor}
                    {selectedDepartment.roomCode
                      ? `, Room ${selectedDepartment.roomCode}`
                      : ""}
                    . Ask any CareSync reception desk for escort assistance.
                  </p>
                )}
              </div>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
