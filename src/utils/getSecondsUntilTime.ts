export default function getSecondsUntilTime(targetTime: string): number {
  // Валидация формата времени
  const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/;
  if (!timeRegex.test(targetTime)) {
    throw new Error('Invalid time format. Use "HH:MM" or "HH:MM:SS"');
  }

  const parts = targetTime.split(':');
  const hours = parseInt(parts[0]);
  const minutes = parseInt(parts[1]);
  const seconds = parts[2] ? parseInt(parts[2]) : 0;

  // Валидация значений
  if (
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59 ||
    seconds < 0 ||
    seconds > 59
  ) {
    throw new Error('Invalid time values');
  }

  const now = new Date();
  const target = new Date(now);
  target.setHours(hours, minutes, seconds, 0);

  // Если время уже прошло сегодня, берем на следующий день
  if (target <= now) {
    target.setDate(target.getDate() + 1);
  }

  return Math.floor((target.getTime() - now.getTime()) / 1000);
}
