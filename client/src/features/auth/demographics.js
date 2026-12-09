export const sexOptions = { "": "Не указан", female: "Женский", male: "Мужской" };
export const sexGroups = { female: sexOptions.female, male: sexOptions.male, unknown: sexOptions[""] };
export const ageGroups = {
  under18: "До 18 лет", "18to24": "18–24", "25to34": "25–34", "35to44": "35–44",
  "45to54": "45–54", "55plus": "55 и старше", unknown: "Не указан"
};

export function demographicFormValues(user) {
  return {
    sex: user?.sex ?? "",
    birthDate: user?.birthDate?.slice(0, 10) ?? ""
  };
}

export function demographicPayload(form) {
  return { sex: form.sex || null, birthDate: form.birthDate || null };
}

export function latestBirthDate() {
  return new Date().toISOString().slice(0, 10);
}
