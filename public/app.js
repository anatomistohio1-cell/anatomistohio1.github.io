let archive = { projects: [] };
let activeCategory = "All";

const projectGrid = document.querySelector("#project-grid");
const photoGrid = document.querySelector("#photo-grid");

async function loadArchive() {
  try {
    const response = await fetch("/api/archive");
    if (!response.ok) throw new Error("Could not load the archive");
    archive = await response.json();
  } catch (error) {
    if (projectGrid) projectGrid.innerHTML = `<div class="archive-state archive-state-error"><p>Archive unavailable</p><span>${escapeHtml(error.message)}</span></div>`;
    if (photoGrid) photoGrid.innerHTML = "";
    return;
  }

  renderFilters();
  render();
  const projectMatch = location.pathname.match(/^\/projects\/([^/]+)\/?$/);
  if (projectMatch) {
    const project = archive.projects.find(p => p.id === decodeURIComponent(projectMatch[1]));
    if (project) renderProjectPage(project);
    else renderArchiveNotFound("Project");
  }
  const photoMatch = location.pathname.match(/^\/photos\/([^/]+)\/?$/);
  if (photoMatch) {
    const match = findPhoto(decodeURIComponent(photoMatch[1]));
    if (match) openPhoto(match.photo.id);
    else renderArchiveNotFound("Photograph");
  }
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
  const imageProjects = projects.filter(p => p.cover || p.photos?.[0]?.display);
  projectGrid.innerHTML = imageProjects.length ? imageProjects.map(p => {
    const image = p.cover || p.photos[0].display;
    return `<article class="project-card" data-project="${p.id}" tabindex="0">
      <div class="image-shell project-image"><span class="image-status">Loading photograph</span><img src="${image}" alt="${escapeHtml(p.title)} cover" loading="lazy"></div>
      <div class="project-card-meta"><p>${escapeHtml(p.category)}${p.date ? ` · ${escapeHtml(p.date)}` : ""}</p><h3>${escapeHtml(p.title)}</h3><p>${escapeHtml(p.description)}</p></div>
    </article>`;
  }).join("") : `<div class="archive-state"><p>No published projects</p><span>New collections will appear here when photographs are uploaded.</span></div>`;

  document.querySelectorAll(".project-card").forEach(card => {
    card.addEventListener("click", () => openProject(card.dataset.project));
    card.addEventListener("keydown", e => { if (e.key === "Enter") openProject(card.dataset.project); });
  });

  const photos = projects.flatMap(p => p.photos || []).slice(0, 24);
  photoGrid.innerHTML = photos.length ? photos.map(p => `
    <figure class="photo-card" data-id="${p.id}" tabindex="0">
      <div class="image-shell"><span class="image-status">Loading photograph</span><img src="${p.display}" alt="${escapeHtml(p.title)}" loading="lazy"></div>
      <figcaption><h3>${escapeHtml(p.title)}</h3>${p.location ? `<p>${escapeHtml(p.location)}</p>` : ""}</figcaption>
    </figure>`).join("") : `<div class="archive-state"><p>No photographs published</p><span>Recent photographs will appear here as collections are added.</span></div>`;
  document.querySelectorAll(".photo-card").forEach(card => {
    const open = () => openPhoto(card.dataset.id);
    card.addEventListener("click", open);
    card.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(); } });
  });
  prepareImageStates();
}

function prepareImageStates(root = document) {
  root.querySelectorAll(".image-shell img").forEach(image => {
    const shell = image.closest(".image-shell");
    const status = shell?.querySelector(".image-status");
    const settle = (failed = false) => {
      shell?.classList.toggle("is-loaded", !failed);
      shell?.classList.toggle("is-error", failed);
      if (status) status.textContent = failed ? "Photograph unavailable" : "";
    };
    if (image.complete) settle(image.naturalWidth === 0);
    image.addEventListener("load", () => settle(false), { once:true });
    image.addEventListener("error", () => settle(true), { once:true });
  });
}

function findPhoto(id) {
  for (const project of archive.projects) {
    const photo = (project.photos || []).find(p => p.id === id);
    if (photo) return { photo, project };
  }
  return null;
}

function openPhoto(id) {
  const match = findPhoto(id);
  if (!match) return;
  const { photo, project } = match;
  const image = document.querySelector("#lightbox-image");
  const status = document.querySelector("#lightbox-status");
  status.textContent = "Loading photograph";
  image.classList.remove("is-loaded");
  image.onload = () => { image.classList.add("is-loaded"); status.textContent = ""; };
  image.onerror = () => { status.textContent = "Photograph unavailable"; };
  image.src = photo.display;
  image.alt = photo.title;
  document.querySelector("#lightbox-title").textContent = photo.title;
  document.querySelector("#lightbox-description").textContent = photo.description || "";
  document.querySelector("#lightbox-location").textContent = [photo.location, photo.notes].filter(Boolean).join(" · ");
  document.querySelector("#lightbox-project").textContent = project.title;
  document.querySelector("#lightbox-project").href = `/projects/${project.id}`;
  const download = document.querySelector("#download");
  download.href = photo.original || photo.display;
  document.querySelector("#lightbox").showModal();
  if (!location.pathname.startsWith("/photos/")) history.pushState({ photo:id }, "", `/photos/${id}`);
}

function openProject(id) {
  const project = archive.projects.find(p => p.id === id);
  if (!project) return;
  history.pushState({ project:id }, "", `/projects/${id}`);
  renderProjectPage(project);
}

function renderProjectPage(project) {
  const photos = project.photos || [];
  document.querySelector("main").innerHTML = `
    <article class="project-page">
      <a class="project-back" href="/">← Archive</a>
      <header class="project-page-header">
        <p class="eyebrow">${escapeHtml(project.category)}${project.date ? ` · ${escapeHtml(project.date)}` : ""}</p>
        <h1>${escapeHtml(project.title)}</h1>
        <p>${escapeHtml(project.description)}</p>
      </header>
      ${project.cover ? `<div class="image-shell project-cover-shell"><span class="image-status">Loading photograph</span><img class="project-cover" src="${project.cover}" alt="${escapeHtml(project.title)} cover"></div>` : ""}
      ${project.story ? `<section class="project-story"><p class="eyebrow">Project story</p><p>${escapeHtml(project.story)}</p></section>` : ""}
      <section class="project-photographs">
        ${photos.length ? photos.map(photo => `
          <figure class="project-photo" data-id="${photo.id}" tabindex="0">
            <div class="image-shell"><span class="image-status">Loading photograph</span><img src="${photo.display}" alt="${escapeHtml(photo.title)}"></div>
            <figcaption><h2>${escapeHtml(photo.title)}</h2>${photo.description ? `<p>${escapeHtml(photo.description)}</p>` : ""}${photo.location ? `<p>${escapeHtml(photo.location)}</p>` : ""}<button type="button" class="text-download" data-download="${photo.id}">Download original</button></figcaption>
          </figure>`).join("") : `<div class="archive-state"><p>No photographs in this project</p></div>`}
      </section>
    </article>`;
  document.querySelectorAll(".project-photo").forEach(card => {
    const open = () => openPhoto(card.dataset.id);
    card.addEventListener("click", event => { if (!event.target.closest("[data-download]")) open(); });
    card.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(); } });
  });
  document.querySelectorAll("[data-download]").forEach(button => button.addEventListener("click", event => {
    event.stopPropagation();
    const match = findPhoto(button.dataset.download);
    if (match) window.location.assign(match.photo.original || match.photo.display);
  }));
  document.querySelector(".project-back").addEventListener("click", event => { event.preventDefault(); history.pushState({}, "", "/"); location.reload(); });
  prepareImageStates();
  window.scrollTo(0, 0);
}

function renderArchiveNotFound(type) {
  document.querySelector("main").innerHTML = `<section class="archive-state archive-not-found"><p>${type} not found</p><a href="/">Return to the archive</a></section>`;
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
  if (session.admin) { renderAdminProjects(); document.querySelector("#admin-dialog").showModal(); }
  else document.querySelector("#login-dialog").showModal();
});
document.querySelector("#login-close").addEventListener("click", () => document.querySelector("#login-dialog").close());
document.querySelector("#admin-close").addEventListener("click", () => document.querySelector("#admin-dialog").close());
document.querySelector("#login-form").addEventListener("submit", async e => {
  e.preventDefault();
  const form = new FormData(e.currentTarget);
  const response = await fetch("/api/login", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ password:form.get("password") }) });
  if (!response.ok) { document.querySelector("#login-error").textContent = "Incorrect password"; return; }
  document.querySelector("#login-dialog").close();
  renderAdminProjects();
  document.querySelector("#admin-dialog").showModal();
});

function resetProjectEditor() {
  document.querySelector("#admin-form").reset();
  document.querySelector("#cover-preview").classList.remove("visible");
  document.querySelector("#cover-preview").removeAttribute("src");
  document.querySelector("#cover-placeholder").textContent = "Choose cover image";
  document.querySelector("#photo-selection").textContent = "No photographs selected";
  document.querySelector("#admin-status").textContent = "";
}

function renderAdminProjects() {
  document.querySelector("#admin-project-list").innerHTML = archive.projects.map(project =>
    `<div class="admin-project-row">
      <button type="button" class="admin-project-item" data-edit-project="${project.id}">${escapeHtml(project.title)}</button>
      <button type="button" class="delete-project" data-delete-project="${project.id}" aria-label="Delete ${escapeHtml(project.title)}">×</button>
    </div>`
  ).join("");
  document.querySelectorAll("[data-edit-project]").forEach(button => button.addEventListener("click", () => {
    const project = archive.projects.find(p => p.id === button.dataset.editProject);
    if (!project) return;
    const form = document.querySelector("#admin-form");
    form.elements.id.value = project.id;
    form.elements.title.value = project.title;
    form.elements.date.value = project.date || "";
    form.elements.category.value = project.category || "";
    form.elements.description.value = project.description || "";
    form.elements.story.value = project.story || "";
    if (project.cover) { document.querySelector("#cover-preview").src = project.cover; document.querySelector("#cover-preview").classList.add("visible"); document.querySelector("#cover-placeholder").textContent = ""; }
  }));
  document.querySelectorAll("[data-delete-project]").forEach(button => button.addEventListener("click", async () => {
    const project = archive.projects.find(p => p.id === button.dataset.deleteProject);
    if (!project || !window.confirm(`Delete “${project.title}”? This removes the project and its metadata.`)) return;
    const response = await fetch(`/api/projects/${encodeURIComponent(project.id)}`, { method:"DELETE" });
    if (!response.ok) {
      document.querySelector("#admin-status").textContent = "Could not delete project";
      return;
    }
    resetProjectEditor();
    await loadArchive();
    renderAdminProjects();
  }));
}

document.querySelector("#new-project").addEventListener("click", resetProjectEditor);
document.querySelector("#cover-file").addEventListener("change", event => {
  const file = event.target.files[0];
  if (!file) return;
  document.querySelector("#cover-preview").src = URL.createObjectURL(file);
  document.querySelector("#cover-preview").classList.add("visible");
  document.querySelector("#cover-placeholder").textContent = "";
});
document.querySelector("#photo-files").addEventListener("change", event => {
  const selection = document.querySelector("#photo-selection");
  const files = [...event.target.files];
  if (!files.length) { selection.textContent = "No photographs selected"; return; }
  selection.innerHTML = "";
  files.forEach(file => { const image=document.createElement("img"); image.src=URL.createObjectURL(file); image.alt=file.name; selection.append(image); });
});
document.querySelector("#admin-form").addEventListener("submit", async e => {
  e.preventDefault();
  const form = e.currentTarget;
  const existing = archive.projects.find(p => p.id === form.elements.id.value);
  const data = {
    id: form.elements.id.value || undefined,
    title: form.elements.title.value,
    date: form.elements.date.value,
    category: form.elements.category.value,
    description: form.elements.description.value,
    story: form.elements.story.value,
    cover: existing?.cover || "",
    photos: existing?.photos || []
  };
  document.querySelector("#admin-status").textContent = "Saving…";
  const response = await fetch("/api/projects", { method:"PUT", headers:{ "Content-Type":"application/json" }, body:JSON.stringify(data) });
  if (!response.ok) { document.querySelector("#admin-status").textContent = "Could not save project"; return; }
  const project = await response.json();
  const coverFile = form.elements.coverFile.files[0];
  if (coverFile) {
    const coverData = new FormData();
    coverData.append("projectId", project.id);
    coverData.append("cover", coverFile);
    await fetch("/api/upload-cover", { method:"POST", body:coverData });
  }
  const photoFiles = form.elements.photos.files;
  if (photoFiles.length) {
    const photoData = new FormData();
    photoData.append("projectId", project.id);
    [...photoFiles].forEach(file => photoData.append("photos", file));
    await fetch("/api/upload", { method:"POST", body:photoData });
  }
  document.querySelector("#admin-status").textContent = "Project saved";
  await loadArchive();
  renderAdminProjects();
});

window.addEventListener("popstate", () => location.reload());
loadArchive();
