export function ageOnDate(birthDate: string, now = new Date()) {
  const [year, month, day] = birthDate.split("-").map(Number);
  const today = (now.getUTCMonth() + 1) * 100 + now.getUTCDate();
  return now.getUTCFullYear() - year - Number(today < month * 100 + day);
}
