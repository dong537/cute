import { staff, services } from '@/prototype/model';
import type { ClinicEdit } from './editorial';
import type { Summary } from './data';
export type Clinic = {
  id: string;
  name: string;
  place: string;
  edit?: ClinicEdit;
  tags: string[];
  hours: string;
};
export function publicClinic(x: Summary, edit?: ClinicEdit): Clinic {
  const { id, name, place, hours, tags } = x;
  return { id, name, place, hours, tags, edit };
}
export function roster(c: Clinic) {
  const seed = parseInt(c.id.slice(-6), 16);
  const special = c.tags.find((v) =>
    ['异宠', '口腔', '猫科', '骨科', '眼科', '皮肤科', '外科', '内科'].includes(
      v,
    ),
  );
  const range = c.hours.match(/(\d{1,2}):(\d\d)[–至-](\d{1,2}):(\d\d)/);
  const min = range ? Number(range[1]) * 60 + Number(range[2]) : 540;
  const max = range ? Number(range[3]) * 60 + Number(range[4]) : 1080;
  const start = Math.ceil(min / 60),
    end = Math.floor(max / 60);
  function stamp(hour: number) {
    return String(hour).padStart(2, '0') + ':00';
  }
  return [0, 1, 2].map((i) => {
    const d = staff[(seed + i * 5) % 12];
    const from =
      end > start
        ? Math.min(end - 1, Math.max(start, [9, 14, 16][i]))
        : [9, 14, 16][i];
    const to = end > start ? Math.min(end, from + 3) : from + 3;
    const focus = [
      ['全科门诊', special || '内科'],
      ['猫科', '口腔科'],
      ['犬科', c.tags.includes('手术') ? '外科' : '皮肤科'],
    ][i];
    return {
      ...d,
      focus: Array.from(new Set(focus)),
      days: [0, 1, 2, 3].map((n) => (seed + 2 * i + n) % 7),
      slot: stamp(from) + '–' + stamp(to),
      ...c.edit?.doctors?.[d.id],
    };
  });
}
export function prices(c: Pick<Clinic, 'id' | 'tags' | 'edit'>) {
  const rate = 0.85 + (parseInt(c.id.slice(-2), 16) % 8) * 0.05;
  return services.map((s, i) =>
    c.edit?.fees && Object.hasOwn(c.edit.fees,i) ? c.edit.fees[i] :
    i === 11 && !c.tags.includes('异宠')
      ? null
      : {
          low: Math.round((s.low * rate) / 5) * 5,
          high: Math.round((s.high * rate) / 5) * 5,
        },
  );
}
export function doctorPath(hospital: string, doctor: number) {
  return `/merchants/${hospital}/doctors/${doctor}`;
}
