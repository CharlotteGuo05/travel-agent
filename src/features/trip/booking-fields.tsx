import { Paperclip, LockKeyhole } from "lucide-react";
import {
  withinBookingLimits,
  fileLimitLabel,
  filesOf,
  isMailHost,
  type Booking,
  type BookingFile,
} from "./booking";

function Visibility({
  label,
  shared,
  change,
}: {
  label: string;
  shared?: boolean;
  change: (v: boolean) => void;
}) {
  return (
    <div
      role="group"
      aria-label={"Visibility for " + label}
      className="grid min-w-0 grid-cols-2 gap-2"
    >
      {["Only me", "Trip members"].map((option, i) => (
        <button
          key={option}
          type="button"
          aria-pressed={Boolean(shared) === (i === 1)}
          className="glass-pill min-h-11 rounded-full px-2 text-xs font-medium text-muted"
          onClick={() => change(i === 1)}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
function read(file: File) {
  return new Promise<BookingFile>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({
        name: file.name,
        data: String(reader.result),
        kind: "ticket",
        shared: false,
      });
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
export function BookingFields({
  booking,
  setBooking,
  setSaving,
  setMessage,
  input,
}: {
  booking: Booking;
  setBooking: (b: Booking) => void;
  setSaving: (v: boolean) => void;
  setMessage: (v: string) => void;
  input: string;
}) {
  const files = filesOf(booking);
  function replace(files: BookingFile[]) {
    setBooking({ ...booking, file: undefined, files });
  }
  function update(i: number, patch: Partial<BookingFile>) {
    replace(files.map((file, j) => (i === j ? { ...file, ...patch } : file)));
  }
  async function add(items: File[]) {
    if (!items.length) return;
    const size = files.reduce(
      (n, f) =>
        n +
        Math.floor((f.data.split(",")[1].replace(/=+$/, "").length * 3) / 4),
      0,
    );
    if (
      !withinBookingLimits(
        files.length + items.length,
        size + items.reduce((n, f) => n + f.size, 0),
      ) ||
      items.some(
        (f) =>
          !f.size ||
          ![
            "application/pdf",
            "image/jpeg",
            "image/png",
            "image/webp",
          ].includes(f.type),
      )
    )
      return setMessage("Choose PDFs, JPEGs, PNGs or WebPs. " + fileLimitLabel);
    setMessage("");
    setSaving(true);
    try {
      replace([...files, ...(await Promise.all(items.map(read)))]);
    } catch {
      setMessage("Could not read file.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <p className="text-sm text-muted">
        Choose who can see each item. Downloaded copies cannot be recalled.
      </p>
      <label className="text-sm font-medium">
        Confirmation number
        <input
          className={input}
          maxLength={200}
          value={booking.confirmation}
          onChange={(e) =>
            setBooking({
              ...booking,
              confirmation: e.target.value,
              shareConfirmation: false,
            })
          }
        />
      </label>
      {booking.confirmation && (
        <Visibility
          label="confirmation"
          shared={booking.shareConfirmation}
          change={(v) => setBooking({ ...booking, shareConfirmation: v })}
        />
      )}
      <label className="text-sm font-medium">
        Deep link
        <input
          className={input}
          type="url"
          placeholder="https://"
          maxLength={2048}
          value={booking.link}
          onChange={(e) =>
            setBooking({
              ...booking,
              link: e.target.value.trim(),
              shareLink: false,
            })
          }
        />
      </label>
      {booking.link && !isMailHost(booking.link) && (
        <Visibility
          label="link"
          shared={booking.shareLink}
          change={(v) => setBooking({ ...booking, shareLink: v })}
        />
      )}
      <label className="text-sm font-medium">
        Gmail link
        <input
          type="url"
          autoComplete="off"
          className={input}
          maxLength={2048}
          value={booking.gmail ?? ""}
          placeholder="https://mail.google.com/…"
          onChange={(e) =>
            setBooking({ ...booking, gmail: e.target.value.trim() })
          }
        />
      </label>
      <p className="flex items-center gap-2 text-xs text-muted">
        <LockKeyhole size={15} />
        Only me · Paste the URL of an open Gmail message.
      </p>
      <label className="glass-pill flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full text-sm focus-within:ring-2">
        <Paperclip size={16} />
        Attach PDF or image
        <input
          type="file"
          className="sr-only"
          multiple
          accept="application/pdf,image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const selected = Array.from(e.target.files ?? []);
            e.target.value = "";
            void add(selected);
          }}
        />
      </label>
      <p className="text-xs text-muted">
        {fileLimitLabel} Only photos appear in the cover gallery.
      </p>
      {files.map((file, i) => (
        <div
          key={i}
          className="grid min-w-0 gap-2 rounded-2xl border border-line p-3 text-sm"
        >
          <button
            type="button"
            className="min-h-11 text-left text-red-800 wrap-anywhere"
            onClick={() => replace(files.filter((_, j) => j !== i))}
          >
            Remove {file.name}
          </button>
          {file.data.startsWith("data:image/") && (
            <select
              aria-label={"Type of " + file.name}
              value={file.kind ?? "ticket"}
              className="min-h-11 rounded-xl border border-line px-2"
              onChange={(e) =>
                update(i, { kind: e.target.value as BookingFile["kind"] })
              }
            >
              <option value="ticket">Ticket</option>
              <option value="qr">QR code</option>
              <option value="photo">Photo</option>
            </select>
          )}
          <Visibility
            label={file.name}
            shared={file.shared}
            change={(v) => update(i, { shared: v })}
          />
        </div>
      ))}
    </>
  );
}
