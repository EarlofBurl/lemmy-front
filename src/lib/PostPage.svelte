<style lang="scss">
	hr {
		border-color: var(--sx-gray-transparent-lighter);
	}

	section.post {
		margin: 0 auto;
	}
	.comment-editor,
	.comment-sort-bar {
		width: 60rem;
		max-width: 100%;
	}
	.page-column {
		overflow: auto;
		position: relative;
		max-height: calc(100vh - var(--app-header-height));
	}
	.post-page-root {
		position: relative;
		flex: 1;
	}
	.centered .post {
		margin: 0 auto;
		width: 80rem;
		max-width: 100%;
	}
</style>

<!-- keydown is just an extra convenience, not the only way to close the post -->
<!-- svelte-ignore a11y-no-static-element-interactions -->
<div class="f-row post-page-root" class:centered on:keydown={onPostPageKeydown}>
	<!-- need tabindex to allow focusing with keyboard to scroll  -->
	<!-- svelte-ignore a11y-no-noninteractive-tabindex -->
	<div
		class="page-column page-column-post virtual-feed-scroll-container f-1"
		tabindex={0}
		use:focus
		bind:this={postColumnEl}
		on:wheel={clearCommentSelection}
		on:pointerdown={clearCommentSelection}
		on:touchstart={clearCommentSelection}
	>
		<section class="f-column p-2 f-1 post">
			{#if closeable}
				<button on:click={dispatchClose} class="tertiary m-2"><Icon icon="times" /> Close Post</button>
			{/if}
			<div class="ml-4 mb-1">
				<Breadcrumbs {links} linkifyLast />
			</div>
			<PostLayout
				{postView}
				{profileId}
				{crossPosts}
				bind:expandPostContent={showPost}
				supportsOverlay={false}
				forceLayout="LIST"
				bind:api={postLayoutApi}
				mode="show"
			>
				<Stack dir="r" slot="before-embed" cl="p-1 pb-3">
					{@const small = $screenDimensions.width < 800 ? 'small' : ''}
					<a href="#comments" class="button tertiary {small}"
						><Icon icon="chevron-down" /> To Comments ({postView.counts.comments})</a
					>
					{#if postAssertions.has.any}
						<button class="tertiary {small}" on:click={() => (showPost = !showPost)}>
							<Icon icon={showPost ? 'eye-slash' : 'newspaper'} />
							{showPost ? 'Hide' : 'Show'} Content
						</button>
					{/if}
				</Stack>
			</PostLayout>
			<hr class="w-100 mt-3" id="comments" bind:this={commentsAnchor} />

			{#if $profile.loggedIn && !postView.post.locked}
				<div class="comment-editor p-2">
					<Accordion bind:open={$showNewCommentComposer} buttonClasses="tertiary">
						<span slot="title">Leave a comment</span>
						{#key $showNewCommentComposer}
							<form bind:this={newCommentForm} use:submitOnHardEnter>
								<CommentEditor
									submitting={$newCommentState.busy}
									bind:value={newCommentText}
									community={postView.community}
								/>
							</form>
						{/key}
					</Accordion>
				</div>
			{/if}

			<h2 class="px-2 mt-6 mb-0">Comments ({postView.counts.comments})</h2>
			<section class="comment-sort-bar">
				<Stack gap={4} dir="r" justify="between" align="center">
					<Stack gap={4} align="center" cl="p-2" dir="r">
						<Select bind:value={selectedSort} name="sort" on:change={reloadComments} label="Sort">
							{#each CommentSortOptions as opt}
								<option value={opt.value}>{opt.label}</option>
							{/each}
						</Select>
						<Search bind:value={searchText} placeholder="Search Comments" />
					</Stack>
					<Stack gap={2} dir="r" align="center">
						<IconButton
							cl="tertiary"
							on:click={collapseReplies}
							icon="reply"
							text="Collapse replies"
							type="button"
							disabled={replyCommentIds.length === 0}
						/>
						<IconButton cl="tertiary" on:click={collapseAllComments} icon="compress" text="Collapse all" />
						<IconButton cl="tertiary" on:click={expandAllComments} icon="expand" text="Expand all" />
						<IconButton cl="tertiary" on:click={reloadComments} icon="refresh" text="Refresh Comments" />
					</Stack>
				</Stack>
			</section>

			{#if viewingSingleCommentThread}
				<Stack dir="r" gap={2} align="center" cl="p-2">
					<a href="/{$profile.instance}/post/{postView.post.id}" class="button secondary"
						><Icon icon="arrow-up-from-bracket" />
						View all comments
					</a>
					{#if rootComment && rootComment.type === 'comment' && commentContextId !== rootComment.view.comment.id}
						<a href="/{$profile.instance}/comment/{commentContextId}" class="button secondary">
							Parent comment
							<Icon icon="turn-up" />
						</a>
					{/if}
				</Stack>
			{/if}
			<ContentViewProvider store={commentCVStore}>
				<CommentTree
					{searchText}
					{commentTree}
					{collapsedComments}
					postOP={postView.creator.actor_id}
					on:expand={expandComment}
					on:new-comment={onNewComment}
					on:more={loadNextCommentPage}
					on:collapse={(e) => toggleCollapse(e.detail)}
					endOfFeed={endOfCommentsFeed || viewingSingleCommentThread}
					loadingContent={loadingComments}
					loadingContentFailed={commentLoadFailed}
					feedEndMessage="No more comments"
					feedEndIcon="comment-slash"
					expandLoadingIds={Array.from(commentExpandLoadingIds)}
					bind:virtualFeedAPI
					bind:viewportTopIndex={commentViewportTopIndex}
					selectedIndex={selectedCommentIndex}
					searchMatchIds={commentSearchMatchIds}
					postLocked={postView.post.locked}
					bind:commentAPIs
				/>
			</ContentViewProvider>
			<PostNavigationBar
				on:scroll-next={onScrollNextTopLevel}
				on:scroll-previous={onScrollPreviousTopLevel}
				on:scroll-next-result={() => onCommentSearchIndexChange(1)}
				on:scroll-previous-result={() => onCommentSearchIndexChange(-1)}
				on:clear-search={() => (searchText = '')}
				{closeable}
				on:close
				{canScrollNext}
				{canScrollPrev}
				{canScrollNextResult}
				{canScrollPrevResult}
				isSearching={searchText !== ''}
				searchResultCount={commentSearchMatchIds.length}
				searchResultIndex={commentSearchResultIndex}
			/>
		</section>
	</div>
</div>

<script lang="ts">
	import { Select, Search, Stack, Icon, Breadcrumbs, Accordion, focus } from 'sheodox-ui';
	import PostLayout from './feeds/posts/PostLayout.svelte';
	import CommentTree from '$lib/comments/CommentTree.svelte';
	import { escapeNonSequentialListMarkers } from '$lib/markdown-utils';
	import type { CommentSortType, CommentView, PostView } from 'lemmy-js-client';
	import PostNavigationBar from './PostNavigationBar.svelte';
	import { CommentSortOptions } from './feed-filters';
	import CommentEditor from './comments/CommentEditor.svelte';
	import { getCommentContextId, nameAtInstance, shouldHandleCommentsScroll } from './nav-utils';
	import IconButton from './IconButton.svelte';
	import {
		createStatefulForm,
		type ActionFn,
		localStorageBackedStore,
		isElementEditable,
		isInteractiveElementBetween,
		submitOnHardEnter
	} from './utils';
	import { getSettingsContext } from './settings-context';
	import { setPostRead } from './feeds/posts/scroll-read';
	import { get } from 'svelte/store';
	import { createEventDispatcher, onDestroy, onMount, tick } from 'svelte';
	import {
		commentViewToContentView,
		createContentViewStore,
		getContentViewStore,
		postViewToContentView
	} from './content-views';
	import ContentViewProvider from './ContentViewProvider.svelte';
	import { profile, instance } from './profiles/profiles';
	import {
		ensureSelectionIndex,
		isNativeScrollKey,
		nextSelectionIndex,
		normalizeSelectionIndex,
		type VirtualFeedAPI
	} from './virtual-feed';
	import { findHotkeyAction } from './hotkeys';
	import { getReplyCommentIds, type CommentAPI, type CommentBranch } from './comments/comment-utils';
	import { buildCommentChildIndex, buildCommentTree } from './comments/comment-tree';
	import { getCommunityContext } from './community-context/community-context';
	import { makePostAssertions, type PostLayoutAPI } from './feeds/posts/post-utils';
	import { getAppContext } from './app-context';
	import { recordDiagnostic } from './freeze-diagnostics';
	import { PostLifecycleMonitor } from './post-lifecycle';

	const dispatch = createEventDispatcher<{ close: void }>();

	export let postView: PostView;
	export let profileId: string;
	export let initialCommentViews: CommentView[] = [];
	export let rootCommentId: null | number = null;
	export let initialScrollToComments = false;
	export let commentsScrollRequest = 0;
	export let centered = false;
	// if the user should see a 'Close' button, useful when viewing a feed in column layout
	export let closeable = false;
	// when we are viewing a post directly we'll already know the cross posts, but we need
	// to load them on mount when viewing in a feed adjacent post
	export let crossPosts: PostView[] | null = null;
	// Only the overlay supplies its session explicitly; other PostPage contexts
	// must not attach their requests to an unrelated active diagnostic session.
	export let diagnosticSession: string | undefined = undefined;

	const showNewCommentComposer = localStorageBackedStore('show-new-comment-composer', true);
	const { nsfwImageHandling, commentDefaultSort, markReadOnOpen, navigationHotkeys } = getSettingsContext();
	const { screenDimensions } = getAppContext();

	let commentAPIs: CommentAPI[] | undefined;
	let postLayoutApi: PostLayoutAPI | undefined;
	let commentsAnchor: HTMLElement;
	let postColumnEl: HTMLElement;
	let commentsMounted = false;
	let lastHandledCommentsScrollRequest = -1;

	const communityContext = getCommunityContext();
	$: communityName = nameAtInstance(postView.community);
	$: communityContext.getCommunity(communityName);

	$: client = $profile.client;
	$: jwt = $profile.jwt;

	$: postAssertions = makePostAssertions(postView);

	const postCVStore = getContentViewStore();
	const lifecycle = new PostLifecycleMonitor(
		() => postView.post.id,
		recordDiagnostic,
		diagnosticSession,
		() => $profile.id
	);

	const commentCVStore = createContentViewStore();
	if (initialCommentViews) {
		commentCVStore.set(initialCommentViews.map(commentViewToContentView));
	}
	$: commentViews = $commentCVStore.map((cv) => cv.view as CommentView);

	let commentExpandLoadingIds = new Set<number>(),
		newCommentForm: HTMLFormElement,
		commentsPageNum = 1,
		selectedSort = $commentDefaultSort,
		newCommentText = '',
		searchText = '',
		loadingComments = false,
		// assume if they came here following a comment link, commenting on the post is less important
		showPost =
			rootCommentId === null && ((!postView.post.nsfw && !postView.community.nsfw) || $nsfwImageHandling === 'SHOW'),
		commentLoadFailed = false,
		endOfCommentsFeed = false,
		virtualFeedAPI: VirtualFeedAPI,
		// the index of the comment at the top of the viewport, used for navigating between comments
		commentViewportTopIndex: number,
		selectedCommentIndex: number | null = null;

	$: viewingSingleCommentThread = rootCommentId !== null;
	$: rootComment = viewingSingleCommentThread
		? $commentCVStore.find((cv) => cv.type === 'comment' && cv.view.comment.id === rootCommentId)
		: null;
	$: commentContextId = rootComment && rootComment.type === 'comment' ? getCommentContextId(rootComment.view) : null;

	const dispatchClose = () => dispatch('close');

	// export so the parent can index them in sorted order with post navigation buttons
	export let commentTree: CommentBranch[] = [];
	let commentSearchMatchIds: number[] = [];
	$: searchComments(commentTree, searchText);
	// the current index in commentSearchMatchIds  we're scrolling through when hitting next/prev search result
	let commentSearchResultIndex = -1;
	// needs to stay within bounds, but also always show it if there's only one comment, else they can't
	// scroll to the comment after the first time
	$: canScrollNextResult =
		commentSearchResultIndex < commentSearchMatchIds.length - 1 || commentSearchMatchIds.length === 1;
	$: canScrollPrevResult = commentSearchResultIndex > 0;

	function onCommentSearchIndexChange(inc: number) {
		if (commentSearchMatchIds.length === 0) {
			commentSearchResultIndex = -1;
			return;
		}
		commentSearchResultIndex = Math.max(0, Math.min(commentSearchMatchIds.length - 1, commentSearchResultIndex + inc));
		const index = commentTree.findIndex((x) => {
			return x.cv.comment.id === commentSearchMatchIds[commentSearchResultIndex];
		});

		if (index !== -1) {
			selectCommentIndex(index);
		}
	}

	function searchComments(commentTree: CommentBranch[], searchText: string) {
		commentSearchResultIndex = -1;
		if (!searchText) {
			commentSearchMatchIds = [];
			return;
		}
		const query = searchText.toLowerCase();

		commentSearchMatchIds = commentTree
			.filter((cb) => {
				const { comment } = cb.cv;
				// deleted comments should not expose their contents
				if (comment.deleted || comment.removed) {
					return false;
				}
				return cb.cv.comment.content.toLowerCase().includes(query);
			})
			.map((cb) => cb.cv.comment.id);
	}

	function getRootPath(rootId: number | null, views: CommentView[]) {
		if (rootCommentId === null) {
			return '0';
		}

		const rootCV = views.find((cv) => cv.comment.id === rootId);

		if (rootCV) {
			const rootPath = rootCV.comment.path.split('.');
			rootPath.pop();
			return rootPath.join('.');
		}

		return '0';
	}

	let collapsedCommentSet = new Set<number>(),
		collapsedComments: number[] = [];

	$: replyCommentIds = getReplyCommentIds(commentViews, rootCommentId);

	function toggleCollapse(commentId: number) {
		collapsedCommentSet.has(commentId) ? collapsedCommentSet.delete(commentId) : collapsedCommentSet.add(commentId);
		collapsedComments = Array.from(collapsedCommentSet);
	}

	function collapseAllComments() {
		collapsedCommentSet = new Set(commentViews.map((cv) => cv.comment.id));
		collapsedComments = Array.from(collapsedCommentSet);
	}

	function collapseReplies() {
		// Add replies without clearing manual top-level collapses.
		collapsedCommentSet = new Set([...collapsedCommentSet, ...replyCommentIds]);
		collapsedComments = Array.from(collapsedCommentSet);
	}

	function expandAllComments() {
		collapsedCommentSet = new Set();
		collapsedComments = [];
	}

	$: rootPath = getRootPath(rootCommentId, commentViews);
	// Index comments by parent path once per commentViews update; rebuilding the
	// tree (new pages, collapse toggles) then only walks the index instead of
	// filtering the full comment list again at every node.
	$: commentChildIndex = buildCommentChildIndex(commentViews);
	$: commentTree = buildCommentTree(rootPath, commentChildIndex, new Set(collapsedComments));
	$: selectedCommentIndex = normalizeSelectionIndex(selectedCommentIndex, commentTree.length);

	function hasOncomingTopLevelComment(startIndex: number, length = 0, inc: number) {
		for (let i = startIndex + inc; i >= 0 && i < length; i += inc) {
			if (commentTree?.[i].depth === 0) {
				return true;
			}
		}
		return false;
	}

	$: navigationCommentIndex = selectedCommentIndex ?? commentViewportTopIndex;
	$: canScrollPrev = hasOncomingTopLevelComment(navigationCommentIndex, commentTree?.length, -1);
	// TODO this isn't quite right, if the last comment is visible on the page but not at the top of the
	// virtual feed it'll think there's still a comment you can 'next' to
	$: canScrollNext = hasOncomingTopLevelComment(navigationCommentIndex, commentTree?.length, 1);

	$: newCommentState = createStatefulForm(newCommentForm, onSubmitNewComment);

	let postIdOfLoadedComments: number | undefined;
	$: {
		// the postView can update when voting on the post in a feed, or more pages of comments load.
		// only invalidate old comments if the post ID is different
		if (postView.post.id !== postIdOfLoadedComments) {
			postIdOfLoadedComments = postView.post.id;
			selectedCommentIndex = null;
			commentSearchResultIndex = -1;
			// in-flight requests were started for the previous post; they are stale now and
			// must not append to the new post's store, loading flags or paging counters
			lifecycle.invalidate();
			loadingComments = false;
			commentExpandLoadingIds = new Set();
			reloadComments();
		}
	}

	function reloadComments() {
		// if we got here by loading comments with a load function (viewing a commend individually)
		// then we shouldn't try resetting or we'll clear the comments out
		if (initialCommentViews.length) {
			return;
		}
		// sorting or refreshing resets the comments; requests still in flight from before
		// the reset are stale and must not append to the fresh store or touch the paging
		// counters, so invalidate them and let the new load own the loading flag
		lifecycle.invalidate();
		loadingComments = false;
		commentExpandLoadingIds = new Set();
		selectedCommentIndex = null;
		commentSearchResultIndex = -1;
		// start over if sorting changes
		commentsPageNum = 1;
		loadedCommentIds.clear();
		commentCVStore.clear();
		endOfCommentsFeed = false;
		loadNextCommentPage();
	}

	function clearCommentSelection() {
		selectedCommentIndex = null;
	}

	function ensureCommentSelection(): number | null {
		selectedCommentIndex = ensureSelectionIndex(
			selectedCommentIndex,
			commentViewportTopIndex ?? -1,
			commentTree.length
		);
		return selectedCommentIndex;
	}

	function selectCommentIndex(index: number | null) {
		selectedCommentIndex = normalizeSelectionIndex(index, commentTree.length);
		if (selectedCommentIndex === null) {
			return;
		}
		postColumnEl?.focus({ preventScroll: true });
		virtualFeedAPI?.scrollToIndex(selectedCommentIndex);
	}

	function moveCommentSelection(delta: number) {
		selectCommentIndex(
			nextSelectionIndex(selectedCommentIndex, commentViewportTopIndex ?? -1, delta, commentTree.length)
		);
	}

	function onScrollPrevious() {
		moveCommentSelection(-1);
	}

	function onScrollNext() {
		moveCommentSelection(1);
	}

	function onScrollPreviousTopLevel() {
		const baseIndex = selectedCommentIndex ?? commentViewportTopIndex ?? -1;
		let previousIndex = -1;

		for (let i = baseIndex - 1; i >= 0; i--) {
			if (commentTree[i].depth === 0) {
				previousIndex = i;
				break;
			}
		}

		selectCommentIndex(previousIndex >= 0 ? previousIndex : ensureCommentSelection());
	}

	function onScrollNextTopLevel() {
		const baseIndex = selectedCommentIndex ?? commentViewportTopIndex ?? -1;
		const nextIndex = commentTree.findIndex((cb, i) => {
			return cb.depth === 0 && i > baseIndex;
		});

		selectCommentIndex(nextIndex >= 0 ? nextIndex : ensureCommentSelection());
	}

	const onSubmitNewComment: ActionFn = async (body) => {
		if (!jwt) {
			return;
		}
		const requestPostId = postView.post.id;
		const request = lifecycle.startRequest('comment-create');
		try {
			const res = await client.createComment({
				content: escapeNonSequentialListMarkers(body.content as string),
				post_id: requestPostId,
				language_id: body.languageId ? Number(body.languageId) : undefined
			});
			if (!lifecycle.isCurrent(request)) {
				// The comment already exists on the server; only its local append is skipped.
				lifecycle.record('comment-create-stale', { postId: requestPostId });
			} else {
				// prevent loading from adding a duplicate of this comment
				loadedCommentIds.add(res.comment_view.comment.id);
				// put the new comment the user posted at the top so they can see it
				commentCVStore.prepend([commentViewToContentView(res.comment_view)]);
			}
			// A successful submit clears the editor even after a refresh/post change;
			// keeping the text would invite a duplicate server-side submission.
			newCommentText = '';
		} finally {
			lifecycle.finishRequest(request);
		}
	};

	function onNewComment(e: CustomEvent<CommentView>) {
		commentCVStore.append([commentViewToContentView(e.detail)]);
	}

	// seed with the initially loaded comments so expanding/loading more never
	// appends duplicates of comments that came with the page load
	const loadedCommentIds = new Set<number>(initialCommentViews.map((cv) => cv.comment.id));

	interface CommentLoadResult {
		comments: number;
		busy: boolean;
		error: boolean;
		// true when the response arrived after the component was destroyed, the post
		// changed or the comments were reset; nothing was applied to the state
		stale: boolean;
	}

	async function loadComments(queryFn: () => Promise<CommentView[]>): Promise<CommentLoadResult> {
		if (loadingComments) {
			return { comments: 0, busy: true, error: false, stale: false };
		}

		const requestPostId = postView.post.id;
		loadingComments = true;
		const request = lifecycle.startRequest('comments');
		// captured before finishRequest drops the token, so the finally block still
		// knows whether this request may clear the loading flag
		let current = false;

		try {
			const newCvs = await queryFn();
			current = lifecycle.isCurrent(request);
			if (!current) {
				// destroyed, post changed or comments reset while loading: discard the
				// response instead of appending it to state that has moved on
				lifecycle.record('comments-response-stale', { postId: requestPostId });
				return { comments: 0, busy: false, error: false, stale: true };
			}
			lifecycle.finishRequest(request, { received: newCvs.length });

			const newComments = newCvs.filter((cv) => !loadedCommentIds.has(cv.comment.id));

			for (const cv of newComments) {
				loadedCommentIds.add(cv.comment.id);
			}

			commentCVStore.append(newComments.map(commentViewToContentView));

			return {
				comments: newComments.length,
				busy: false,
				error: false,
				stale: false
			};
		} catch (e) {
			// todo show an error message
			if (!current) {
				current = lifecycle.isCurrent(request);
			}
			return {
				comments: 0,
				busy: false,
				error: true,
				stale: !current
			};
		} finally {
			lifecycle.finishRequest(request);
			if (current) {
				// only the current request may clear the flag; a stale one would
				// wrongly mark a newer in-flight load as done
				loadingComments = false;
			}
		}
	}

	async function loadNextCommentPage() {
		lifecycle.record('comments-load-start', {
			postId: postView.post.id,
			page: commentsPageNum,
			loadingComments,
			endOfCommentsFeed,
			viewingSingleCommentThread
		});
		// when viewing a single comment thread, we don't want to load more comments
		if (!commentLoadFailed && (viewingSingleCommentThread || loadingComments || endOfCommentsFeed)) {
			return;
		}

		const requestPostId = postView.post.id;
		const requestPage = commentsPageNum;
		const { comments, busy, error, stale } = await loadComments(async () => {
			const { comments } = await client.getComments({
				post_id: postView.post.id,
				limit: 100,
				page: commentsPageNum++,
				max_depth: 3,
				sort: selectedSort as CommentSortType,
				type_: 'All'
			});
			return comments;
		});
		if (stale) {
			// the post changed or the comments were reset while this page was loading;
			// a newer request owns the store, loading flags and paging counters now,
			// so don't let this late response touch them (not even the page decrement)
			lifecycle.record('comments-load-stale', { postId: requestPostId, page: requestPage });
			return;
		}
		commentLoadFailed = error;

		if (!busy && comments === 0) {
			endOfCommentsFeed = true;
		}
		if (error) {
			commentLoadFailed = true;
			// revert to the failed page, so it can be retried
			commentsPageNum--;
		}
		lifecycle.record('comments-load-end', {
			postId: postView.post.id,
			page: commentsPageNum,
			comments,
			busy,
			error,
			endOfCommentsFeed
		});
	}

	async function expandComment(e: CustomEvent<number>) {
		commentExpandLoadingIds.add(e.detail);
		commentExpandLoadingIds = commentExpandLoadingIds;
		const { stale } = await loadComments(async () => {
			const { comments } = await client.getComments({
				post_id: postView.post.id,
				limit: 100,
				parent_id: e.detail,
				max_depth: 3,
				sort: selectedSort as CommentSortType,
				type_: 'All'
			});
			return comments;
		});

		if (!stale) {
			// a stale response belongs to a previous post or reset; the reload already
			// cleared the loading ids, so the late request must not touch them
			commentExpandLoadingIds.delete(e.detail);
			commentExpandLoadingIds = commentExpandLoadingIds;
		}
	}

	$: links = [
		{
			text: 'Home',
			href: `/${$instance}`
		},
		{
			text: communityName,
			href: `/${$instance}/c/${communityName}/`
		}
	];

	$: if (
		shouldHandleCommentsScroll(
			commentsMounted,
			initialScrollToComments,
			commentsScrollRequest,
			lastHandledCommentsScrollRequest
		)
	) {
		lastHandledCommentsScrollRequest = commentsScrollRequest;
		void scrollToCommentsAnchor(commentsScrollRequest);
	}

	async function scrollToCommentsAnchor(requestId: number) {
		await tick();
		if (requestId !== commentsScrollRequest || !initialScrollToComments) {
			return;
		}
		commentsAnchor?.scrollIntoView({ block: 'start' });
	}

	onDestroy(() => {
		lifecycle.destroy();
	});

	onMount(async () => {
		commentsMounted = true;
		lifecycle.record('post-mount', { postId: postView.post.id, loggedIn: !!jwt });
		if (jwt) {
			const requestPostId = postView.post.id,
				requestProfileId = profileId,
				requestClient = client;
			const request = lifecycle.startRequest('post-get');
			try {
				// getting the post has a side effect of marking its comments as read;
				// the post itself is only marked read if the user wants it to be
				const res = await requestClient.getPost({ id: requestPostId });
				if (!lifecycle.isCurrent(request)) {
					// The post was closed or replaced while the request was in flight, so the
					// response must not touch component state, the content store or read state.
					// Limit: calling getPost has already marked the post's comments as read on
					// the server; that server-side side effect cannot be undone here, only the
					// local application of the response is skipped.
					lifecycle.record('post-get-stale', { postId: requestPostId });
					return;
				}
				if (get(markReadOnOpen)) {
					res.post_view.read = true;
					res.post_view.unread_comments = 0;
				}
				lifecycle.finishRequest(request, { crossPosts: res.cross_posts.length });
				lifecycle.record('post-get', { postId: postView.post.id, crossPosts: res.cross_posts.length });
				crossPosts = res.cross_posts;
				postCVStore.updateView(postViewToContentView(res.post_view));
				lifecycle.record('post-update-view', { postId: postView.post.id });

				if (get(markReadOnOpen)) {
					// mark it on the server as well so the read state persists
					lifecycle.record('post-mark-read', { postId: postView.post.id });
					setPostRead(requestPostId, true, requestProfileId);
				}
			} finally {
				lifecycle.finishRequest(request);
			}
		}
	});

	function runSelectedCommentAction(action: 'upvoteItem' | 'downvoteItem' | 'saveItem') {
		const index = ensureCommentSelection();
		const api = index === null ? undefined : commentAPIs?.[index];
		postColumnEl?.focus({ preventScroll: true });
		if (action === 'upvoteItem') {
			void api?.upvote();
		} else if (action === 'downvoteItem') {
			void api?.downvote();
		} else {
			void api?.save();
		}
	}

	function onPostPageKeydown(e: KeyboardEvent) {
		if (e.defaultPrevented || isElementEditable(e.target as HTMLElement)) {
			return;
		}
		const action = findHotkeyAction($navigationHotkeys, 'post', e);
		if (!action) {
			if (isNativeScrollKey(e.key)) {
				clearCommentSelection();
			}
			return;
		}
		if (action === 'closePost' && !closeable) {
			return;
		}
		// Do not steal Enter/Space from a focused link, button, or role=button element.
		if ((e.key === 'Enter' || e.key === ' ') && isInteractiveElementBetween(postColumnEl, e.target as HTMLElement)) {
			return;
		}

		e.preventDefault();
		switch (action) {
			case 'nextItem':
				onScrollNext();
				break;
			case 'previousItem':
				onScrollPrevious();
				break;
			case 'nextTopLevel':
				searchText ? onCommentSearchIndexChange(1) : onScrollNextTopLevel();
				break;
			case 'previousTopLevel':
				searchText ? onCommentSearchIndexChange(-1) : onScrollPreviousTopLevel();
				break;
			case 'closePost':
				// TODO make this also check for pending replies
				if (!newCommentText || confirm('You have an unsubmitted comment, are you sure you want to close the post?')) {
					dispatchClose();
				}
				break;
			case 'upvoteItem':
			case 'downvoteItem':
			case 'saveItem':
				runSelectedCommentAction(action);
				break;
			case 'upvotePost':
				postColumnEl?.focus({ preventScroll: true });
				void postLayoutApi?.upvote();
				break;
			case 'downvotePost':
				postColumnEl?.focus({ preventScroll: true });
				void postLayoutApi?.downvote();
				break;
			case 'savePost':
				postColumnEl?.focus({ preventScroll: true });
				void postLayoutApi?.save();
				break;
			default:
				break;
		}
	}
</script>
