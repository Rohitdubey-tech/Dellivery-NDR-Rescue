/** Calls the server and returns JSON. Throws an Error with the server's message if it fails. */
export async function request(path, body, headers = {}) {
  const options = body && {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  };
  const res = await fetch(path, options);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

/** Desk console calls. The X-Ops header proves the request came from this app. */
export const ops = (path, body) => request(`/api/ops/${path}`, body, { "X-Ops": "1" });
