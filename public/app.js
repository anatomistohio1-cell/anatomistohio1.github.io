let archive = { projects: [] };
let activeCategory = "All";

const projectGrid = document.querySelector("#project-grid");
const photoGrid = document.querySelector("#photo-grid");

async function loadArchive() {
  const response = await fetch("/api/archive");
  if (!response.ok) throw new Error("Could not load the archive");
  archive = await response.json();
  renderFilters();
  render();
}

function renderFilters() {
  const categories = ["All", ...new Set(archive.projects.map(p => p.category).filter(Boolean))];
  document.querySelector("#filters").innerHTML = categories.map(c =>
    `<button class="${c === activeCategory ? "active" : ""}" data-category="${c}">${c}</button>`
  ).join("");
  document.querySelectorAll("[data-category]").forEach(button => button.addEventListener("click", () => {
    activeCategory = button.dataset.category;
    renderFilters();
    render();
  }));
}

function render() {
  const query = document.querySelector("#search").value.trim().toLowerCase();
  const projects = archive.projects.filter(p =>
    (activeCategory === "All" || p.category === activeCategory) &&
    (!query || [p.title, p.category, p.description].join(" ").toLowerCase().includes(query))
  );
  document.querySelector("#project-count").textContent = `${projects.length.toString().padStart(2,"0")} collections`;
  projectGrid.innerHTML = projects.map(p => `
    <article class="project-card" data-project="${p.id}" tabindex="0">
      <img src="${p.cover || p.photos[0]?.display || ""}" alt="" loading="lazy">
      <h3>${escapeHtml(p.title)}</h3>
      <p>${escapeHtml(p.category)} · ${escapeHtml(p.date)} — ${escapeHtml(p.description)}</p>
    </article>`).join("");
  document.querySelectorAll(".project-card").forEach(card => {
    card.addEventListener("click", () => openProject(card.dataset.project));
    card.addEventListener("keydown", e => { if (e.key === "Enter") openProject(card.dataset.project); });
  });
  const photos = projects.flatMap(p => p.photos || []).slice(0, 24);
  photoGrid.innerHTML = photos.map(p => `
    <figure class="photo-card" data-id="${p.id}" tabindex="0">
      <img src="${p.display}" alt="${escapeHtml(p.title)}" loading="lazy">
      <h3>${escapeHtml(p.title)}</h3>
      <p>${escapeHtml(p.location)}</p>
    </figure>`).join("");
  document.querySelectorAll(".photo-card").forEach(card => {
    card.addEventListener("click", () => openPhoto(card.dataset.id));
    card.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openPhoto(card.dataset.id);
      }
    });
  });
}

function findPhoto(id) {
  for (const project of archive.projects) {
    const photo = (project.photos || []).find(p => p.id === id);
    if (photo) return photo;
  }
}

function openPhoto(id) {
  const photo = findPhoto(id);
  if (!photo) return;
  document.querySelector("#lightbox-image").src = photo.display;
  document.querySelector("#lightbox-image").alt = photo.title;
  document.querySelector("#lightbox-title").textContent = photo.title;
  document.querySelector("#lightbox-description").textContent = photo.description;
  document.querySelector("#lightbox-location").textContent = [photo.location, photo.notes].filter(Boolean).join(" · ");
  document.querySelector("#download").href = photo.original || photo.display;
  document.querySelector("#lightbox").showModal();
}

function openProject(id) {
  const project = archive.projects.find(p => p.id === id);
  if (!project) return;
  const photos = project.photos || [];
  photoGrid.innerHTML = photos.map(p => `
    <figure class="photo-card" data-id="${p.id}" tabindex="0">
      <img src="${p.display}" alt="${escapeHtml(p.title)}" loading="lazy">
      <h3>${escapeHtml(p.title)}</h3><p>${escapeHtml(p.location)}</p>
    </figure>`).join("");
  document.querySelector("#gallery").scrollIntoView();
  document.querySelector("#gallery h2").textContent = project.title;
  document.querySelectorAll(".photo-card").forEach(card => {
    card.addEventListener("click", () => openPhoto(card.dataset.id));
    card.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openPhoto(card.dataset.id);
      }
    });
  });
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;" })[c]);
}

document.querySelector("#search").addEventListener("input", render);
document.querySelector("#lightbox-close").addEventListener("click", () => document.querySelector("#lightbox").close());
document.querySelector(".menu-button").addEventListener("click", e => {
  const nav = document.querySelector("nav");
  nav.classList.toggle("open");
  e.currentTarget.setAttribute("aria-expanded", nav.classList.contains("open"));
});
document.querySelector("#admin-toggle").addEventListener("click", async () => {
  const session = await fetch("/api/session").then(r => r.json());
  (session.admin ? document.querySelector("#admin-dialog") : document.querySelector("#login-dialog")).showModal();
});
document.querySelector("#login-close").addEventListener("click", () => document.querySelector("#login-dialog").close());
document.querySelector("#admin-close").addEventListener("click", () => document.querySelector("#admin-dialog").close());
document.querySelector("#login-form").addEventListener("submit", async e => {
  e.preventDefault();
  const form = new FormData(e.currentTarget);
  const response = await fetch("/api/login", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ password:form.get("password") }) });
  if (!response.ok) { document.querySelector("#login-error").textContent = "Incorrect password"; return; }
  document.querySelector("#login-dialog").close();
  document.querySelector("#admin-dialog").showModal();
});
document.querySelector("#admin-form").addEventListener("submit", async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.currentTarget));
  data.photos = [];
  const response = await fetch("/api/projects", { method:"PUT", headers:{ "Content-Type":"application/json" }, body:JSON.stringify(data) });
  if (!response.ok) { alert("Could not save project"); return; }
  document.querySelector("#admin-dialog").close();
  await loadArchive();
});

loadArchive().catch(error => { projectGrid.innerHTML = `<p>${escapeHtml(error.message)}</p>`; });
