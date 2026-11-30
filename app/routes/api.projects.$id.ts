import type { Route } from "./+types/api.projects.$id";
import { getUser, requireUser } from "../server/auth.server";
import { canView, getProject, restoreRender, setLabelText, setVisibility, toDesignItem } from "../server/projects.server";
import { MAX_RENDER_LABEL_LENGTH } from "../../lib/constants";

export async function loader({ request, params }: Route.LoaderArgs) {
    const user = await getUser(request);
    const project = getProject(params.id);

    if (!project || !canView(project, user?.id)) return Response.json({ error: "Project not found" }, { status: 404 });

    return Response.json({ project: toDesignItem(project, { withHistory: project.owner_id === user?.id }) });
}

export async function action({ request, params }: Route.ActionArgs) {
    if (request.method !== "PATCH") return Response.json({ error: "Method not allowed" }, { status: 405 });

    const user = await requireUser(request);
    const project = getProject(params.id);
    if (!project || project.owner_id !== user.id) return Response.json({ error: "Project not found" }, { status: 404 });

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return Response.json({ error: "Invalid request body" }, { status: 400 });
    let updated = project;

    if ("isPublic" in body) {
        if (typeof body.isPublic !== "boolean") return Response.json({ error: "isPublic must be a boolean" }, { status: 400 });
        updated = setVisibility(project.id, body.isPublic);
    }

    if ("labelText" in body) {
        if (body.labelText !== null && typeof body.labelText !== "string") {
            return Response.json({ error: "labelText must be a string or null" }, { status: 400 });
        }
        updated = setLabelText(project.id, body.labelText?.trim().slice(0, MAX_RENDER_LABEL_LENGTH) || null);
    }

    if ("activeRenderId" in body) {
        const restored = typeof body.activeRenderId === "string" ? restoreRender(project.id, body.activeRenderId) : null;
        if (!restored) return Response.json({ error: "Verze nenalezena" }, { status: 404 });
        updated = restored;
    }

    return Response.json({ project: toDesignItem(updated, { withHistory: true }) });
}
