import crypto from "node:crypto";
import { getDb } from "./db.server";
import { saveProjectImage } from "./storage.server";
import type { ProjectKind } from "../../lib/constants";

type DbProject = {
    id: string;
    owner_id: string;
    name: string;
    source_file: string;
    rendered_file: string | null;
    is_public: number;
    kind: ProjectKind;
    style: string | null;
    instructions: string | null;
    label_text: string | null;
    created_at: string;
    updated_at: string;
};

const fileUrl = (projectId: string, fileName: string, version: string) =>
    `/files/${projectId}/${fileName}?v=${encodeURIComponent(version)}`;

type DbRender = {
    id: string;
    project_id: string;
    file: string;
    style: string | null;
    instructions: string | null;
    created_at: string;
};

export const listRenders = (projectId: string) =>
    getDb()
        .prepare("SELECT * FROM renders WHERE project_id = ? ORDER BY created_at DESC")
        .all(projectId) as DbRender[];

export const getRender = (projectId: string, renderId: string) =>
    getDb().prepare("SELECT * FROM renders WHERE project_id = ? AND id = ?").get(projectId, renderId) as DbRender | undefined;

export const isRenderFile = (projectId: string, fileName: string) =>
    !!getDb().prepare("SELECT 1 FROM renders WHERE project_id = ? AND file = ?").get(projectId, fileName);

const toRenderVersion = (render: DbRender): RenderVersion => ({
    id: render.id,
    image: fileUrl(render.project_id, render.file, render.created_at),
    style: render.style,
    instructions: render.instructions,
    createdAt: render.created_at,
});

// The version history is only included for the owner; shared viewers see the current render alone.
export const toDesignItem = (project: DbProject, options?: { withHistory?: boolean }): DesignItem => ({
    id: project.id,
    name: project.name,
    sourceImage: fileUrl(project.id, project.source_file, project.created_at),
    renderedImage: project.rendered_file ? fileUrl(project.id, project.rendered_file, project.updated_at) : null,
    timestamp: new Date(project.updated_at).getTime(),
    ownerId: project.owner_id,
    isPublic: !!project.is_public,
    kind: project.kind,
    style: project.style,
    instructions: project.instructions,
    labelText: project.label_text,
    ...(options?.withHistory ? { renders: listRenders(project.id).map(toRenderVersion), activeRender: project.rendered_file } : {}),
});

export const getProject = (id: string) =>
    getDb().prepare("SELECT * FROM projects WHERE id = ?").get(id) as DbProject | undefined;

export const canView = (project: DbProject, userId: string | null | undefined) =>
    !!project.is_public || project.owner_id === userId;

export const listProjects = (ownerId: string) =>
    getDb()
        .prepare("SELECT * FROM projects WHERE owner_id = ? ORDER BY updated_at DESC")
        .all(ownerId) as DbProject[];

export const createProject = async ({ ownerId, name, kind, source, mimeType }: { ownerId: string; name: string; kind: ProjectKind; source: Buffer; mimeType: string }) => {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const sourceFile = await saveProjectImage(id, "source", source, mimeType);

    getDb()
        .prepare("INSERT INTO projects (id, owner_id, name, kind, source_file, rendered_file, is_public, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, 0, ?, ?)")
        .run(id, ownerId, name, kind, sourceFile, now, now);

    return getProject(id)!;
};

// `design` records the style and request a room render was made with.
export const saveRender = async (project: DbProject, image: Buffer, mimeType: string, design?: { style: string | null; instructions: string | null }) => {
    const renderId = crypto.randomUUID();
    const renderedFile = await saveProjectImage(project.id, `render-${renderId}`, image, mimeType);
    const now = new Date().toISOString();
    const db = getDb();

    db.prepare("INSERT INTO renders (id, project_id, file, style, instructions, created_at) VALUES (?, ?, ?, ?, ?, ?)")
        .run(renderId, project.id, renderedFile, design?.style ?? null, design?.instructions ?? null, now);
    db.prepare("UPDATE projects SET rendered_file = ?, style = ?, instructions = ?, updated_at = ? WHERE id = ?")
        .run(renderedFile, design?.style ?? null, design?.instructions ?? null, now, project.id);
    db.prepare("UPDATE users SET render_count = render_count + 1 WHERE id = ?").run(project.owner_id);

    return getProject(project.id)!;
};

// Makes an earlier version the current render again (the one shown, downloaded and shared).
export const restoreRender = (projectId: string, renderId: string) => {
    const render = getRender(projectId, renderId);
    if (!render) return null;

    getDb().prepare("UPDATE projects SET rendered_file = ?, style = ?, instructions = ?, updated_at = ? WHERE id = ?")
        .run(render.file, render.style, render.instructions, new Date().toISOString(), projectId);
    return getProject(projectId)!;
};

export const setLabelText = (projectId: string, labelText: string | null) => {
    getDb().prepare("UPDATE projects SET label_text = ? WHERE id = ?").run(labelText, projectId);
    return getProject(projectId)!;
};

export const setVisibility = (projectId: string, isPublic: boolean) => {
    getDb().prepare("UPDATE projects SET is_public = ? WHERE id = ?").run(isPublic ? 1 : 0, projectId);
    return getProject(projectId)!;
};
