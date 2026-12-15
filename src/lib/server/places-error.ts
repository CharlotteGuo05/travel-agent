// Never log provider messages, request headers, or location text.
export function placesReason(status: number, body: unknown) {
  if (status === 429) return "QUOTA_EXCEEDED";
  const error = (
    body as { error?: { details?: { reason?: unknown }[] } } | null
  )?.error;
  const known = [
    "API_KEY_INVALID",
    "API_KEY_EXPIRED",
    "API_KEY_SERVICE_BLOCKED",
    "API_KEY_HTTP_REFERRER_BLOCKED",
    "API_KEY_IP_ADDRESS_BLOCKED",
    "SERVICE_DISABLED",
    "BILLING_DISABLED",
    "CONSUMER_INVALID",
    "RATE_LIMIT_EXCEEDED",
    "QUOTA_EXCEEDED",
  ];
  if (Array.isArray(error?.details)) {
    for (const item of error.details) {
      if (typeof item?.reason === "string" && known.includes(item.reason))
        return item.reason;
    }
  }
  return status === 403
    ? "PERMISSION_DENIED"
    : status === 400
      ? "INVALID_REQUEST"
      : "PROVIDER_ERROR";
}
