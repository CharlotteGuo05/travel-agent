export type Booking = {
  confirmation: string;
  link: string;
  file?: { name: string; data: string };
};
export const emptyBooking: Booking = { confirmation: "", link: "" };
export function safeLink(link: string) {
  try {
    const url = new URL(link);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      link.length <= 2048
    );
  } catch {
    return false;
  }
}
export type FlightInfo = {
  airline: string;
  flightNumber: string;
  departure: string;
  arrival: string;
  date: string;
  time: string;
  endDate: string;
  endTime: string;
  timeZone: string;
  endTimeZone: string;
  title: string;
};
