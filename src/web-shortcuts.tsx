import WebWidgetSettings, { BubbleGarden } from "./web-widget-settings";
import { widgetSettings, websiteIcon } from "./web-widget";
import { bubbleIcons } from "./shortcut-symbols";
import groups from "./shortcut-symbols.json";
import { useState } from "react";
import * as store from "./store";
import { nativeApp } from "./platform";
import { PersonalOS } from "./native";
import { normalizeWebsite } from "./web-utils";
export async function openWebsite(url: string) {
  const valid = normalizeWebsite(url);
  if (nativeApp) await PersonalOS.openWeb({ url: valid });
  else window.open(valid, "_blank", "noopener,noreferrer");
}
export function WebLinks({ home = false }: { home?: boolean }) {
  const links = store
    .list("web-shortcut")
    .filter((x) => !home || x.data.home)
    .sort((a, b) => (a.data.order || 0) - (b.data.order || 0));
  return (
    <section className="panel">
      <h2>{home ? "Pinned websites" : "Your Web"}</h2>
      <p className="subtle">
        {nativeApp
          ? "Opens in Chrome, or your available browser."
          : "Opens in a new browser tab."}{" "}
        Organize links in Web Shortcut.
      </p>
      <BubbleGarden
        links={links.map((r) => ({
          id: r.id,
          name: r.data.name,
          url: r.data.url,
          icon: websiteIcon(r.data.url, r.data.icon),
        }))}
        title={widgetSettings().title}
        theme={widgetSettings().theme}
        labels={widgetSettings().labels}
        columns={home ? 4 : 6}
        rows={Math.max(1, Math.ceil(links.length / (home ? 4 : 6)))}
      />
      {!links.length && <p>No websites saved here yet.</p>}
    </section>
  );
}
export default function WebShortcuts() {
  const [id, setId] = useState(""),
    [name, setName] = useState(""),
    [url, setUrl] = useState(""),
    [group, setGroup] = useState(""),
    [home, setHome] = useState(true),
    [widget, setWidget] = useState(true),
    [icon, setIcon] = useState("auto"),
    [filter, setFilter] = useState(""),
    [error, setError] = useState("");
  const links = store
    .list("web-shortcut")
    .sort((a, b) => (a.data.order || 0) - (b.data.order || 0));
  const clear = () => {
    setId("");
    setName("");
    setUrl("");
    setGroup("");
    setHome(true);
    setWidget(true);
    setIcon("auto");
  };
  async function move(index: number, delta: number) {
    const a = links[index],
      b = links[index + delta];
    if (!b) return;
    for (let i = 0; i < links.length; i++)
      await store.put(links[i].id, { ...links[i].data, order: i });
    await store.put(a.id, { ...a.data, order: index + delta });
    await store.put(b.id, { ...b.data, order: index });
  }
  return (
    <div className="tool-stack">
      <WebLinks />
      <WebWidgetSettings />
      <section className="panel">
        <h2>{id ? "Edit website" : "Add website"}</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const normalized = normalizeWebsite(url);
              const data = {
                ...(id ? store.get(id) : {}),
                type: "web-shortcut",
                name: name.trim() || new URL(normalized).hostname,
                url: normalized,
                group: group.trim(),
                home,
                widget,
                icon,
                order: id ? (store.get(id)?.order ?? 0) : links.length,
              };
              if (id) await store.put(id, data);
              else store.create("web-shortcut", data);
              clear();
              setError("");
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          <div className="form-grid">
            <label>
              Website
              <input
                required
                placeholder="youtube.com"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
            </label>
            <label>
              Name
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label>
              Folder
              <input value={group} onChange={(e) => setGroup(e.target.value)} />
            </label>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={home}
              onChange={(e) => setHome(e.target.checked)}
            />
            Show on home screen
          </label>
          <details className="symbol-picker">
            <summary>
              Website symbol · {icon === "auto" ? "Automatic" : icon}
            </summary>
            <button
              type="button"
              aria-pressed={icon === "auto"}
              onClick={() => setIcon("auto")}
            >
              Choose from website address
            </button>
            {Object.entries(groups).map(([category, items]) => (
              <section key={category}>
                <h3>{category}</h3>
                <div>
                  {Object.keys(items).map((key) => {
                    const Icon = bubbleIcons[key as keyof typeof bubbleIcons];
                    return (
                      <button
                        type="button"
                        key={key}
                        title={key}
                        aria-label={"Use " + key + " symbol"}
                        aria-pressed={key === icon}
                        onClick={() => setIcon(key)}
                      >
                        <Icon size={23} />
                        <small>{key}</small>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </details>
          <label className="check">
            <input
              type="checkbox"
              checked={widget}
              onChange={(e) => setWidget(e.target.checked)}
            />
            Include in phone widget
          </label>
          <div className="action-row">
            <button className="primary">
              {id ? "Save changes" : "Add website"}
            </button>
            {id && (
              <button type="button" onClick={clear}>
                Cancel
              </button>
            )}
          </div>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </form>
      </section>
      <section className="panel">
        <label>
          Filter by folder
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All folders</option>
            {[...new Set(links.map((x) => x.data.group || "Unfiled"))].map(
              (g) => (
                <option key={g}>{g}</option>
              ),
            )}
          </select>
        </label>
        {links.map(
          (r, i) =>
            (!filter || (r.data.group || "Unfiled") === filter) && (
              <article className="shortcut-row" key={r.id}>
                <div>
                  <strong>{r.data.name}</strong>
                  <p>{r.data.url}</p>
                  <small>{r.data.group || "Unfiled"}</small>
                </div>
                <div className="action-row">
                  <button
                    onClick={() => {
                      setId(r.id);
                      setName(r.data.name);
                      setUrl(r.data.url);
                      setGroup(r.data.group);
                      setHome(r.data.home);
                      setWidget(r.data.widget !== false);
                      setIcon(r.data.icon || "auto");
                    }}
                  >
                    Edit
                  </button>
                  <button
                    disabled={!i}
                    aria-label={"Move " + r.data.name + " up"}
                    onClick={() => void move(i, -1)}
                  >
                    ↑
                  </button>
                  <button
                    disabled={i === links.length - 1}
                    aria-label={"Move " + r.data.name + " down"}
                    onClick={() => void move(i, 1)}
                  >
                    ↓
                  </button>
                  <button
                    onClick={() => {
                      if (confirm("Delete this website shortcut?"))
                        void store.remove(r.id);
                    }}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ),
        )}
      </section>
    </div>
  );
}
