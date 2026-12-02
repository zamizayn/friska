// Estimated delivery time, set per branch and sent with each branch in whole minutes
// (deliveryTimeMinutes, null when none is set). Same rules as utils/deliveryTime.js on the server.

/** 90 -> "1 hour 30 mins"; '' when there is no estimate. */
export const formatDeliveryTime = (minutes) => {
  let rest = Number(minutes);
  if (!Number.isInteger(rest) || rest <= 0) return '';
  const parts = [];
  for (const [size, one, many] of [[1440, 'day', 'days'], [60, 'hour', 'hours'], [1, 'min', 'mins']]) {
    const count = Math.floor(rest / size);
    if (count > 0) {
      parts.push(`${count} ${count === 1 ? one : many}`);
      rest -= count * size;
    }
  }
  return parts.slice(0, 2).join(' ');
};
