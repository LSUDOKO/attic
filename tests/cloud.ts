import { boxFromEnv, sha1Of } from "../src/export/box";

type Node = { id: string; type: "file" | "folder"; name: string; parent: string; contents?: Uint8Array };
export type Cloud = ReturnType<typeof standIn>;

/**
 * A stand-in for Box behind its connector, on a real port. It answers in the shapes of the published API: lists in pages
 * with a total, sha1 of every file, 409 for a taken name, and a redirect to another address for a download. It refuses to
 * delete or change anything, as the real connector does.
 */
export function standIn({ refuse = (_: string): number => 0, wait = 0, page = 2 } = {}) {
  const nodes: Node[] = [];
  const calls: { method: string; path: string; headers: Headers }[] = [];
  const state = { down: false, lapses: 0 };
  let lastId = 100;
  const inside = (parent: string) => nodes.filter((node) => node.parent === parent);
  const add = (node: Omit<Node, "id">) => {
    nodes.push({ ...node, id: String(++lastId) });
    return nodes.at(-1)!;
  };
  const taken = (parent: string, name: string) => inside(parent).find((node) => node.name.toLowerCase() === name.toLowerCase());
  const inUse = (node: Node) => Response.json({ type: "error", status: 409, code: "item_name_in_use", context_info: { conflicts: node } }, { status: 409 });
  const shown = ({ id, type, name, contents }: Node) => (type === "folder" ? { type, id, name } : { type, id, name, sha1: sha1Of(contents!), size: contents!.length });

  // Box keeps what is in the files somewhere else, and its links there open once without a key.
  const storage = Bun.serve({ port: 0, fetch: (request) => new Response(nodes.find(({ id }) => id === new URL(request.url).pathname.slice(1))!.contents as BodyInit) });
  const server = Bun.serve({
    port: 0,
    async fetch(request) {
      const url = new URL(request.url);
      const path = url.pathname.replace("/v1/gateway/box/c1", "");
      calls.push({ method: request.method, path, headers: request.headers });
      await Bun.sleep(wait);
      if (state.down) return new Response("a page that is not JSON", { status: 503 });
      if (state.lapses > 0) return state.lapses--, new Response("", { status: 401 });
      const route = `${request.method} ${path}`;
      if (route === "POST /2.0/folders") {
        const { name, parent } = (await request.json()) as { name: string; parent: { id: string } };
        if (/[/\\]|\s$/.test(name)) return Response.json({ code: "item_name_invalid" }, { status: 400 });
        const other = taken(parent.id, name);
        return other ? inUse(other) : Response.json(shown(add({ type: "folder", name, parent: parent.id })), { status: 201 });
      }
      if (route === "POST /upload/files/content") {
        const parts = [...((await request.formData()).entries() as Iterable<[string, unknown]>)];
        // Box reads the attributes first, and fails when the file comes before them.
        if (parts.map(([part]) => part).join() !== "attributes,file") return Response.json({ code: "bad_request" }, { status: 400 });
        const { name, parent } = JSON.parse(parts[0]![1] as string);
        const status = refuse(name);
        if (status) return Response.json({ message: `no ${name}` }, { status });
        const other = taken(parent.id, name);
        if (other) return inUse(other);
        return Response.json({ total_count: 1, entries: [shown(add({ type: "file", name, parent: parent.id, contents: await (parts[1]![1] as Blob).bytes() }))] }, { status: 201 });
      }
      const [, folder] = route.match(/^GET \/2\.0\/folders\/(\d+)\/items$/) ?? [];
      if (folder) {
        // A limit above what Box allows is lowered, and the answer says to what.
        const limit = Math.min(Number(url.searchParams.get("limit")), page);
        const offset = Number(url.searchParams.get("offset"));
        const all = [{ type: "web_link", id: "9", name: "a bookmark" }, ...inside(folder).map(shown)];
        return Response.json({ total_count: all.length, limit, offset, entries: all.slice(offset, offset + limit) });
      }
      const [, file] = route.match(/^GET \/2\.0\/files\/(\d+)\/content$/) ?? [];
      if (file) return Response.redirect(`http://localhost:${storage.port}/${file}`, 302);
      return Response.json({ error: "forbidden by gateway policy" }, { status: 403 });
    },
  });
  server.unref();
  storage.unref();

  const pathOf = (node: Node): string => {
    const parent = nodes.find(({ id }) => id === node.parent);
    return parent ? `${pathOf(parent)}/${node.name}` : node.name;
  };
  const at = (path: string) => nodes.find((node) => pathOf(node) === path);
  const folder = (path: string): string => {
    if (path === "") return "0";
    const name = path.split("/").at(-1)!;
    return at(path)?.id ?? add({ type: "folder", name, parent: folder(path.split("/").slice(0, -1).join("/")) }).id;
  };
  return {
    box: boxFromEnv({ ATTIC_BOX_URL: `http://localhost:${server.port}/v1/gateway/box/c1/` }, fetch, 1)!,
    calls, state,
    get folders() {
      return nodes.filter(({ type }) => type === "folder").map(pathOf);
    },
    /** What is in every file, by its path. */
    get files() {
      return new Map(nodes.filter(({ type }) => type === "file").map((node) => [pathOf(node), new TextDecoder().decode(node.contents)]));
    },
    bytes: (path: string) => at(path)!.contents!,
    idOf: (path: string) => at(path)!.id,
    /** What the owner does in Box by hand. A file that is there gets new contents and keeps its id. */
    drop(path: string, contents: Uint8Array | string) {
      const bytes = typeof contents === "string" ? new TextEncoder().encode(contents) : contents;
      const there = at(path);
      if (there) there.contents = bytes;
      else add({ type: "file", name: path.split("/").at(-1)!, parent: folder(path.split("/").slice(0, -1).join("/")), contents: bytes });
    },
    takeAway: (path: string) => void nodes.splice(nodes.indexOf(at(path)!), 1),
  };
}

/** One record, NAME = Rao, as dBASE III writes it. */
export function table() {
  const bytes = new Uint8Array(32 + 32 + 1 + 5).fill(0);
  bytes.set([0x03, 97, 8, 15, 1, 0, 0, 0, 65, 0, 5, 0]);
  bytes.set(new TextEncoder().encode("NAME\0\0\0\0\0\0\0C"), 32);
  bytes[48] = 4;
  bytes[64] = 0x0d;
  bytes.set(new TextEncoder().encode(" Rao "), 65);
  return bytes;
}
