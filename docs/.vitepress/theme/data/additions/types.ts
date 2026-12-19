import type { DatabaseProfileData } from '../databaseProfiles';
import type { DatabaseGuideData } from '../databaseGuides';
import type { ConnectionStringProfile } from '../connectionStrings';

/** Product manuals with reviewed examples, separate from the recorded Docker datasets. */
export interface ProductAddition {
  profile: DatabaseProfileData;
  guide: DatabaseGuideData;
  connection: ConnectionStringProfile;
  release: { slug: string; title: string };
  source: string;
  keywords: string[];
}
