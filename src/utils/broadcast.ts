import { Response } from "express";

type Client = {
  id: number;
  res: Response;
};

let clients: Client[] = [];
let clientId = 0;

export function addClient(res: Response) {
  clientId++;
  const newClient: Client = { id: clientId, res };
  clients.push(newClient);

  // tulis header SSE
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.write("\n");

  return newClient.id;
}

export function removeClient(id: number) {
  clients = clients.filter((c) => c.id !== id);
}

export function broadcast(data: any) {
  const payload = `data: ${JSON.stringify(data)}\n\n`;
  clients.forEach((client) => client.res.write(payload));
}
