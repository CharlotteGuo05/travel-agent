import { filesOf, partBytes, type Booking, type BookingFile } from "./booking";

export async function uploadBooking(
  trip: string,
  booking: Booking,
  progress: (message: string) => void,
) {
  const files: BookingFile[] = [];
  const selected = filesOf(booking);
  if (!selected.some((f) => f.source)) return booking;
  const total = selected.reduce((n, f) => n + (f.source?.size ?? 0), 0);
  let sent = 0;
  for (const file of selected) {
    const { source, ...meta } = file;
    if (source) {
      const path = "/api/trips/" + trip + "/files/" + meta.data;
      for (let offset = 0; offset < source.size; offset += partBytes) {
        const body = source.slice(offset, offset + partBytes);
        progress(
          "Uploading attachments · " + Math.floor((sent * 100) / total) + "%",
        );
        const response = await fetch(path, {
          method: "PUT",
          headers: {
            "Content-Type": source.type,
            "X-File-Size": String(source.size),
            "X-File-Part": String(offset / partBytes),
          },
          body,
        });
        if (!response.ok) throw Error("Upload failed");
        sent += body.size;
      }
      meta.data = path;
    }
    files.push(meta);
  }
  progress("Saving…");
  return { ...booking, file: undefined, files };
}
