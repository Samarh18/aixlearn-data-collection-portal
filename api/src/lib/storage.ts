import { BlobServiceClient, ContainerClient } from "@azure/storage-blob";
import { db } from "../db";

let ready: Promise<ContainerClient> | undefined;

// One private container. Files are only ever read through the API.
function container(): Promise<ContainerClient> {
  ready ??= (async () => {
    const connection = process.env.STORAGE_CONNECTION;
    if (!connection) throw new Error("STORAGE_CONNECTION is not set");
    const client = BlobServiceClient.fromConnectionString(connection).getContainerClient("uploads");
    await client.createIfNotExists();
    return client;
  })().catch(error => { ready = undefined; throw error; });
  return ready;
}

export async function putFile(path: string, bytes: Buffer): Promise<void> {
  await (await container()).getBlockBlobClient(path).uploadData(bytes);
}
export async function getFile(path: string): Promise<Buffer> {
  return (await container()).getBlockBlobClient(path).downloadToBuffer();
}

// Every stored file's name and last-changed time (for the self-check).
export async function listFiles(): Promise<{ name: string; modified: Date }[]> {
  const out: { name: string; modified: Date }[] = [];
  for await (const blob of (await container()).listBlobsFlat()) out.push({ name: blob.name, modified: blob.properties.lastModified ?? new Date(0) });
  return out;
}

// Deletes files whose records are gone. Anything that fails stays listed for the next run.
export async function purgeFiles(): Promise<number> {
  const { rows } = await db().query("SELECT id, blob_path FROM blob_deletions WHERE not_before <= now() ORDER BY id LIMIT 500");
  let removed = 0;
  for (const row of rows) {
    try {
      await (await container()).getBlockBlobClient(row.blob_path).deleteIfExists();
      await db().query("DELETE FROM blob_deletions WHERE id = $1", [row.id]);
      removed++;
    } catch {
      continue;
    }
  }
  return removed;
}
