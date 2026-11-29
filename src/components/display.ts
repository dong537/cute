export const sourceNames: Record<string, string> = {
  bagong: '八公', uchongs: '优宠网', achong: '爱宠网', mengchong: '萌宠网', apwol: '动物星球',
  cnbzfw: '中殡网', ixuanmu: '爱选墓', mxttx: '墓讯通', fsygroup: '福寿园', yzgmw: '殡仪用品网',
  jnmudi: '济南墓地网', lingyuan024: '沈阳陵园网', ixuanmu_cn: '爱选墓资料站', zangli: '葬礼网',
};

export const formatCount = (value: number) => new Intl.NumberFormat('zh-CN').format(value);
export function formatDate(value: string | null | undefined) {
  if (!value) return '时间未注明';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? value : new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}

export function directoryUrl(values: { q?: string; province?: string; type?: string; page?: number }) {
  const query = new URLSearchParams();
  if (values.q) query.set('q', values.q);
  if (values.province) query.set('province', values.province);
  if (values.type) query.set('type', values.type);
  if (values.page && values.page > 1) query.set('page', String(values.page));
  return query.size ? '/?' + query.toString() : '/';
}

export function typeLabel(type: string) {
  return ({ merchant: '商家', facility: '服务机构', hospital: '宠物医院', shop: '宠物店',
    pet_hospital: '宠物医院', pet_store: '宠物店', business: '商家', unknown: '商家资料' } as Record<string, string>)[type] ?? type;
}
