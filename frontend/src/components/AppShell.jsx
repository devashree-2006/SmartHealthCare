import { useEffect, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import CareSyncLogo from "./CareSyncLogo";
import {
  BellIcon,
  BuildingIcon,
  ChevronDownIcon,
  CloseIcon,
  HelpCircleIcon,
  LogOutIcon,
  MenuIcon,
  UserIcon,
} from "./Icons";

export default function AppShell({
  portalName,
  portalKey = "patient",
  menuLabel = "WORKSPACE",
  navItems = [],
  activeItem,
  onSelectItem,
  currentSectionTitle,
  user = { name: "CareSync User", subtitle: "Account", initials: "C" },
  onLogout,
  onProfileClick,
  helpTitle = "Need assistance?",
  helpText = "Contact CareSync support for help with your workspace.",
  topbarExtra = null,
  notifications = [],
  onMarkNotificationRead = null,
  profileDetails = null,
  children,
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [activeModal, setActiveModal] = useState("");

  const topbarActionsRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        topbarActionsRef.current &&
        !topbarActionsRef.current.contains(event.target)
      ) {
        setShowNotifications(false);
        setShowProfileMenu(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const currentDateLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const handleNavClick = (itemId) => {
    if (onSelectItem) {
      onSelectItem(itemId);
    }
    setSidebarOpen(false);
  };

  const sectionLabel = currentSectionTitle || activeItem || "Dashboard";

  return (
    <div className="cs-shell" data-portal={portalKey}>
      {sidebarOpen && (
        <div
          className="cs-sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`cs-sidebar ${sidebarOpen ? "is-open" : ""}`}
        aria-label={`${portalName} sidebar`}
      >
        <div className="cs-sidebar__top">
          <div className="cs-sidebar__brand-row">
            <CareSyncLogo size="md" subtitle="Smart Healthcare" />
            <button
              type="button"
              className="cs-icon-btn cs-sidebar__close"
              aria-label="Close navigation menu"
              onClick={() => setSidebarOpen(false)}
            >
              <CloseIcon size={18} />
            </button>
          </div>

          <div className="cs-portal-pill">
            <span className="cs-portal-pill__dot" />
            <span>{portalName}</span>
          </div>
        </div>

        <div className="cs-sidebar__user">
          <div className="cs-avatar cs-avatar--md">{user.initials}</div>
          <div className="cs-sidebar__user-meta">
            <strong>{user.name}</strong>
            <span>{user.subtitle}</span>
          </div>
        </div>

        <div className="cs-sidebar__section-label">{menuLabel}</div>

        <nav className="cs-nav" aria-label={`${portalName} navigation`}>
          {navItems.map((item) => {
            const IconComponent = item.icon;
            if (item.to) {
              return (
                <NavLink
                  key={item.id || item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    `cs-nav__item ${isActive ? "is-active" : ""}`
                  }
                >
                  {IconComponent && (
                    <span className="cs-nav__icon">
                      <IconComponent size={18} />
                    </span>
                  )}
                  <span className="cs-nav__label">{item.label}</span>
                  {item.badge !== undefined && item.badge !== null && (
                    <span className="cs-nav__badge">{item.badge}</span>
                  )}
                </NavLink>
              );
            }

            const isActive = activeItem === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`cs-nav__item ${isActive ? "is-active" : ""}`}
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? "page" : undefined}
              >
                {IconComponent && (
                  <span className="cs-nav__icon">
                    <IconComponent size={18} />
                  </span>
                )}
                <span className="cs-nav__label">{item.label}</span>
                {item.badge !== undefined && item.badge !== null && (
                  <span className="cs-nav__badge">{item.badge}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="cs-sidebar__bottom">
          <div className="cs-help-card">
            <div className="cs-help-card__icon">
              <HelpCircleIcon size={17} />
            </div>
            <div>
              <strong>{helpTitle}</strong>
              <p>{helpText}</p>
            </div>
          </div>

          <div className="cs-sidebar__footer">
            <span className="cs-online-status">
              <span className="cs-online-dot" />
              System Online
            </span>

            {onLogout && (
              <button
                type="button"
                className="cs-logout-btn"
                onClick={onLogout}
              >
                <LogOutIcon size={16} />
                <span>Log out</span>
              </button>
            )}
          </div>
        </div>
      </aside>

      <div className="cs-main">
        <header className="cs-topbar">
          <div className="cs-topbar__left">
            <button
              type="button"
              className="cs-icon-btn cs-menu-toggle"
              aria-label="Open navigation menu"
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen(true)}
            >
              <MenuIcon size={20} />
            </button>

            <div className="cs-mobile-brand">
              <CareSyncLogo size="sm" showSubtitle={false} />
            </div>

            <div className="cs-breadcrumb" aria-label="Breadcrumb">
              <span>CareSync</span>
              <span className="cs-breadcrumb__sep">/</span>
              <span>{portalName}</span>
              <span className="cs-breadcrumb__sep">/</span>
              <strong>{sectionLabel}</strong>
            </div>
          </div>

          <div className="cs-topbar__right" ref={topbarActionsRef}>
            <span className="cs-date-chip">{currentDateLabel}</span>

            {topbarExtra}

            <div className="cs-popover-anchor">
              <button
                type="button"
                className="cs-icon-btn cs-notification-btn"
                aria-label="Toggle notifications"
                aria-expanded={showNotifications}
                onClick={() => {
                  setShowNotifications((prev) => !prev);
                  setShowProfileMenu(false);
                }}
              >
                <BellIcon size={18} />
                {notifications.some((item) => item.isRead === false || item.isRead === undefined) && (
                  <span className="cs-notif-dot" />
                )}
              </button>

              {showNotifications && (
                <div className="cs-popover cs-notif-panel" role="region" aria-label="Notifications">
                  <div className="cs-popover__header">
                    <h3>Notifications</h3>
                    <button
                      type="button"
                      className="cs-icon-btn cs-icon-btn--sm"
                      aria-label="Close notifications"
                      onClick={() => setShowNotifications(false)}
                    >
                      <CloseIcon size={15} />
                    </button>
                  </div>

                  <div className="cs-notif-list">
                    {notifications.length === 0 ? (
                      <div className="cs-notif-empty">
                        You are all caught up. No new notifications.
                      </div>
                    ) : (
                      notifications.map((item) => (
                        <div
                          key={item.id}
                          className="cs-notif-item"
                          style={item.isRead ? { opacity: 0.72 } : undefined}
                        >
                          <span
                            className={`cs-notif-type cs-notif-type--${item.type || "info"}`}
                          />
                          <div className="cs-notif-item__body">
                            <strong>
                              {item.title}
                              {item.isRead === false && (
                                <span
                                  className="cs-badge cs-badge--info"
                                  style={{ marginLeft: 6, fontSize: "0.7rem", padding: "1px 6px" }}
                                >
                                  New
                                </span>
                              )}
                            </strong>
                            <p>{item.message}</p>
                            <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 2 }}>
                              {item.time && <small>{item.time}</small>}
                              {onMarkNotificationRead && item.isRead === false && (
                                <button
                                  type="button"
                                  className="cs-btn cs-btn--ghost cs-btn--sm"
                                  style={{ padding: "1px 6px", fontSize: "0.72rem" }}
                                  onClick={() => onMarkNotificationRead(item.id)}
                                >
                                  Mark read
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="cs-popover__footer">
                    CareSync {portalName}
                  </div>
                </div>
              )}
            </div>

            <div className="cs-popover-anchor">
              <button
                type="button"
                className="cs-user-trigger"
                aria-expanded={showProfileMenu}
                onClick={() => {
                  setShowProfileMenu((prev) => !prev);
                  setShowNotifications(false);
                }}
              >
                <span className="cs-avatar cs-avatar--sm">{user.initials}</span>
                <span className="cs-user-trigger__info">
                  <strong>{user.name}</strong>
                  <small>{user.subtitle}</small>
                </span>
                <ChevronDownIcon size={15} />
              </button>

              {showProfileMenu && (
                <div className="cs-popover cs-profile-menu">
                  <div className="cs-profile-menu__header">
                    <span className="cs-avatar cs-avatar--md">{user.initials}</span>
                    <div>
                      <strong>{user.name}</strong>
                      <small>{user.subtitle}</small>
                    </div>
                  </div>

                  {(onProfileClick || profileDetails) && (
                    <button
                      type="button"
                      className="cs-popover__action"
                      onClick={() => {
                        setShowProfileMenu(false);
                        if (onProfileClick) {
                          onProfileClick();
                        } else {
                          setActiveModal("profile");
                        }
                      }}
                    >
                      <UserIcon size={16} />
                      <span>My Profile</span>
                    </button>
                  )}

                  {profileDetails?.hospital && (
                    <button
                      type="button"
                      className="cs-popover__action"
                      onClick={() => {
                        setShowProfileMenu(false);
                        setActiveModal("hospital");
                      }}
                    >
                      <BuildingIcon size={16} />
                      <span>CareSync Hospital</span>
                    </button>
                  )}

                  {onLogout && (
                    <button
                      type="button"
                      className="cs-popover__action cs-popover__action--danger"
                      onClick={() => {
                        setShowProfileMenu(false);
                        onLogout();
                      }}
                    >
                      <LogOutIcon size={16} />
                      <span>Log out</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="cs-content">{children}</div>

        <footer className="cs-footer">
          <span>© 2026 CareSync · Smart Healthcare Management Platform</span>
          <span className="cs-online-status">
            <span className="cs-online-dot" />
            {portalName}
          </span>
        </footer>
      </div>

      {activeModal && profileDetails && (
        <div
          className="cs-modal-backdrop"
          onClick={() => setActiveModal("")}
        >
          <div
            className="cs-modal cs-modal--sm"
            role="dialog"
            aria-modal="true"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="cs-modal__header">
              <div>
                <p className="cs-eyebrow">CARESYNC ACCOUNT</p>
                <h2>
                  {activeModal === "profile"
                    ? profileDetails.title || "Account Profile"
                    : "CareSync Hospital"}
                </h2>
              </div>
              <button
                type="button"
                className="cs-modal__close"
                aria-label="Close dialog"
                onClick={() => setActiveModal("")}
              >
                <CloseIcon size={18} />
              </button>
            </div>

            <div className="cs-modal__body">
              {activeModal === "profile" ? (
                <div className="cs-profile-modal-summary">
                  <div className="cs-avatar cs-avatar--lg">{user.initials}</div>
                  <h3>{user.name}</h3>
                  <p>{user.subtitle}</p>
                  <div className="cs-detail-list">
                    {(profileDetails.rows || []).map(([label, value]) => (
                      <div key={label} className="cs-detail-row">
                        <span>{label}</span>
                        <strong>{value}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="cs-profile-modal-summary">
                  <div className="cs-avatar cs-avatar--lg cs-avatar--teal">
                    <BuildingIcon size={26} />
                  </div>
                  <h3>CareSync Hospital</h3>
                  <p>Smart Healthcare Management Platform</p>
                  <div className="cs-detail-list">
                    <div className="cs-detail-row">
                      <span>Organization</span>
                      <strong>CareSync Healthcare</strong>
                    </div>
                    <div className="cs-detail-row">
                      <span>Platform</span>
                      <strong>Unified Clinical & Operations Suite</strong>
                    </div>
                    <div className="cs-detail-row">
                      <span>Module</span>
                      <strong>{portalName}</strong>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="cs-modal__actions">
              <button
                type="button"
                className="cs-btn cs-btn--primary"
                onClick={() => setActiveModal("")}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
