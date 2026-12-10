import { useEffect, useState } from "react";
import {
  EMPTY_PROFILE,
  parseProfile,
  PROFILE_KEY,
  profileSchema,
  type VisitorProfile,
} from "@/lib/visitor-profile";

export function useVisitorProfile() {
  const [profile, setProfile] = useState<VisitorProfile>(EMPTY_PROFILE);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      setProfile(parseProfile(window.localStorage.getItem(PROFILE_KEY)));
    } catch {
      setProfile({ ...EMPTY_PROFILE });
    }
    setReady(true);
  }, []);
  function saveProfile(value: VisitorProfile) {
    const validated = profileSchema.parse(value);
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(validated));
    setProfile(validated);
  }
  return { profile, ready, saveProfile };
}
