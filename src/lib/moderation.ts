import type { GetSiteResponse } from 'lemmy-js-client';

/** Lemmy report endpoints allow instance admins and community moderators. */
export function siteUserCanModerate(site: Pick<GetSiteResponse, 'my_user'>): boolean {
	const myUser = site.my_user;
	if (!myUser) {
		return false;
	}
	return !!myUser.local_user_view?.local_user?.admin || (myUser.moderates?.length ?? 0) > 0;
}
