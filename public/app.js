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
  const projectMatch = location.pathname.match(/^\/projects\/([^/]+)\/?$/);
  if (projectMatch) {
    const project = archive.projects.find(p => p.id === decodeURIComponent(projectMatch[1]));
    if (project) renderProjectPage(project);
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
  history.pushState({ project:id }, "", `/projects/${id}`);
  renderProjectPage(project);
}

function renderProjectPage(project) {
  const photos = project.photos || [];
  document.querySelector("main").innerHTML = `
    <article class="project-page">
      <a class="project-back" href="/">← Archive</a>
      <header class="project-page-header">
        <p class="eyebrow">${escapeHtml(project.category)} · ${escapeHtml(project.date)}</p>
        <h1>${escapeHtml(project.title)}</h1>
        <p>${escapeHtml(project.description)}</p>
      </header>
      ${project.cover ? `<img class="project-cover" src="${project.cover}" alt="${escapeHtml(project.title)} cover">` : ""}
      ${project.story ? `<section class="project-story"><p class="eyebrow">Project story</p><p>${escapeHtml(project.story)}</p></section>` : ""}
      <section class="project-photographs">
        ${photos.map(photo => `
          <figure class="project-photo" data-id="${photo.id}" tabindex="0">
            <img src="${photo.display}" alt="${escapeHtml(photo.title)}" loading="lazy">
            <figcaption><h2>${escapeHtml(photo.title)}</h2>${photo.description ? `<p>${escapeHtml(photo.description)}</p>` : ""}${photo.location ? `<p>${escapeHtml(photo.location)}</p>` : ""}</figcaption>
          </figure>`).join("")}
      </section>
    </article>`;
  document.querySelectorAll(".project-photo").forEach(card => {
    card.addEventListener("click", () => openPhoto(card.dataset.id));
    card.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openPhoto(card.dataset.id); }
    });
  });
  document.querySelector(".project-back").addEventListener("click", event => { event.preventDefault(); history.pushState({}, "", "/"); location.reload(); });
  window.scrollTo(0, 0);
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
  if (session.admin) {
    renderAdminProjects();
    document.querySelector("#admin-dialog").showModal();
  } else {
    document.querySelector("#login-dialog").showModal();
  }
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
    `<button type="button" class="admin-project-item" data-edit-project="${project.id}">${escapeHtml(project.title)}</button>`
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
    if (project.cover) {
      document.querySelector("#cover-preview").src = project.cover;
      document.querySelector("#cover-preview").classList.add("visible");
      document.querySelector("#cover-placeholder").textContent = "";
    }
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
  files.forEach(file => {
    const image = document.createElement("img");
    image.src = URL.createObjectURL(file);
    image.alt = file.name;
    selection.append(image);
  });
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
  if (!response.ok) { alert("Could not save project"); return; }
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

loadArchive().catch(error => {
  const target = document.querySelector("#project-grid");
  if (target) target.innerHTML = `<p>${escapeHtml(error.message)}</p>`;
});
