# Script to update import paths after component restructuring

Write-Host "Updating import paths..." -ForegroundColor Green

# Define mappings: old path -> new path
$mappings = @{
    # Post components
    "'@/components/Post'" = "'@/components/posts'"
    '"@/components/Post"' = '"@/components/posts"'
    "'@/components/Posts'" = "'@/components/posts'"
    '"@/components/Posts"' = '"@/components/posts"'
    "'@/components/PostOptions'" = "'@/components/posts'"
    '"@/components/PostOptions"' = '"@/components/posts"'
    '"@/components/PostSkeleton"' = '"@/components/posts"'
    "'@/components/PostSkeleton'" = "'@/components/posts'"
    '"@/components/PostVisualMedia"' = '"@/components/posts"'
    "'@/components/PostVisualMedia'" = "'@/components/posts'"
    '"@/components/PostVisualMediaContainer"' = '"@/components/posts"'
    "'@/components/PostVisualMediaContainer'" = "'@/components/posts'"
    '"@/components/PostImageBlurred"' = '"@/components/posts"'
    "'@/components/PostImageBlurred'" = "'@/components/posts'"
    '"@/components/CreatePostDialog"' = '"@/components/posts"'
    "'@/components/CreatePostDialog'" = "'@/components/posts'"
    '"@/components/CreatePostModalLauncher"' = '"@/components/posts"'
    "'@/components/CreatePostModalLauncher'" = "'@/components/posts'"
    '"@/components/CreatePostOptions"' = '"@/components/posts"'
    "'@/components/CreatePostOptions'" = "'@/components/posts'"
    '"@/components/CreatePostSort"' = '"@/components/posts"'
    "'@/components/CreatePostSort'" = "'@/components/posts'"
    '"@/components/CreatePostSortItem"' = '"@/components/posts"'
    "'@/components/CreatePostSortItem'" = "'@/components/posts'"
    
    # Comment components
    '"@/components/Comment"' = '"@/components/comments"'
    "'@/components/Comment'" = "'@/components/comments'"
    '"@/components/Comments"' = '"@/components/comments"'
    "'@/components/Comments'" = "'@/components/comments'"
    '"@/components/CommentContent"' = '"@/components/comments"'
    "'@/components/CommentContent'" = "'@/components/comments'"
    '"@/components/CommentCreate"' = '"@/components/comments"'
    "'@/components/CommentCreate'" = "'@/components/comments'"
    '"@/components/CommentReply"' = '"@/components/comments"'
    "'@/components/CommentReply'" = "'@/components/comments'"
    '"@/components/CommentReplies"' = '"@/components/comments"'
    "'@/components/CommentReplies'" = "'@/components/comments'"
    
    # Profile components
    '"@/components/ProfileActionButtons"' = '"@/components/profile"'
    "'@/components/ProfileActionButtons'" = "'@/components/profile'"
    '"@/components/ProfileBlock"' = '"@/components/profile"'
    "'@/components/ProfileBlock'" = "'@/components/profile'"
    '"@/components/EditProfileForm"' = '"@/components/profile"'
    "'@/components/EditProfileForm'" = "'@/components/profile'"
    '"@/components/ProfileCompletionBanner"' = '"@/components/profile"'
    "'@/components/ProfileCompletionBanner'" = "'@/components/profile'"
    
    # Feed components
    '"@/components/FeedFilters"' = '"@/components/feed"'
    "'@/components/FeedFilters'" = "'@/components/feed'"
    '"@/components/FeedStories"' = '"@/components/feed"'
    "'@/components/FeedStories'" = "'@/components/feed'"
    '"@/components/FeedTrending"' = '"@/components/feed"'
    "'@/components/FeedTrending'" = "'@/components/feed'"
    '"@/components/FeedWelcome"' = '"@/components/feed"'
    "'@/components/FeedWelcome'" = "'@/components/feed'"
    
    # Discovery components
    '"@/components/DiscoverFilters"' = '"@/components/discovery"'
    "'@/components/DiscoverFilters'" = "'@/components/discovery'"
    '"@/components/DiscoverProfile"' = '"@/components/discovery"'
    "'@/components/DiscoverProfile'" = "'@/components/discovery'"
    '"@/components/DiscoverProfiles"' = '"@/components/discovery"'
    "'@/components/DiscoverProfiles'" = "'@/components/discovery'"
    '"@/components/DiscoverSearch"' = '"@/components/discovery"'
    "'@/components/DiscoverSearch'" = "'@/components/discovery'"
    
    # Activity components
    '"@/components/Activity"' = '"@/components/activity"'
    "'@/components/Activity'" = "'@/components/activity'"
    '"@/components/ActivityCard"' = '"@/components/activity"'
    "'@/components/ActivityCard'" = "'@/components/activity'"
    '"@/components/ActivityIcon"' = '"@/components/activity"'
    "'@/components/ActivityIcon'" = "'@/components/activity'"
    
    # Video components
    '"@/components/VideoPlayer"' = '"@/components/videos"'
    "'@/components/VideoPlayer'" = "'@/components/videos'"
    '"@/components/VideoSkeleton"' = '"@/components/videos"'
    "'@/components/VideoSkeleton'" = "'@/components/videos'"
    '"@/components/VideoUploadProgress"' = '"@/components/videos"'
    "'@/components/VideoUploadProgress'" = "'@/components/videos'"
    
    # AI components
    '"@/components/AIAssistButton"' = '"@/components/ai"'
    "'@/components/AIAssistButton'" = "'@/components/ai'"
    '"@/components/AIAutoComplete"' = '"@/components/ai"'
    "'@/components/AIAutoComplete'" = "'@/components/ai'"
    '"@/components/AIImageCaptionButton"' = '"@/components/ai"'
    "'@/components/AIImageCaptionButton'" = "'@/components/ai'"
    '"@/components/AIPostSuggestions"' = '"@/components/ai"'
    "'@/components/AIPostSuggestions'" = "'@/components/ai'"
    '"@/components/AIVideoMetadataButton"' = '"@/components/ai"'
    "'@/components/AIVideoMetadataButton'" = "'@/components/ai'"
    
    # Channel components (already in subfolder, just update references)
    '"@/components/channel/ChannelBenefits"' = '"@/components/channel"'
    "'@/components/channel/ChannelBenefits'" = "'@/components/channel'"
    '"@/components/channel/ChannelDashboard"' = '"@/components/channel"'
    "'@/components/channel/ChannelDashboard'" = "'@/components/channel'"
    '"@/components/channel/CreateChannelForm"' = '"@/components/channel"'
    "'@/components/channel/CreateChannelForm'" = "'@/components/channel'"
    '"@/components/channel/DashboardActionCard"' = '"@/components/channel"'
    "'@/components/channel/DashboardActionCard'" = "'@/components/channel'"
    '"@/components/channel/EditChannelForm"' = '"@/components/channel"'
    "'@/components/channel/EditChannelForm'" = "'@/components/channel'"
    '"@/components/channel/NoChannelView"' = '"@/components/channel"'
    "'@/components/channel/NoChannelView'" = "'@/components/channel'"
    '"@/components/channel/UploadVideoForm"' = '"@/components/channel"'
    "'@/components/channel/UploadVideoForm'" = "'@/components/channel'"
    
    # Shared modals
    '"@/components/AlertDialog"' = '"@/components/shared/modals"'
    "'@/components/AlertDialog'" = "'@/components/shared/modals'"
    '"@/components/GenericDialog"' = '"@/components/shared/modals"'
    "'@/components/GenericDialog'" = "'@/components/shared/modals'"
    '"@/components/Modal"' = '"@/components/shared/modals"'
    "'@/components/Modal'" = "'@/components/shared/modals'"
    '"@/components/ImageWarningDialog"' = '"@/components/shared/modals"'
    "'@/components/ImageWarningDialog'" = "'@/components/shared/modals'"
    '"@/components/NSFWWarningDialog"' = '"@/components/shared/modals"'
    "'@/components/NSFWWarningDialog'" = "'@/components/shared/modals'"
    '"@/components/VisualMediaDialog"' = '"@/components/shared/modals"'
    "'@/components/VisualMediaDialog'" = "'@/components/shared/modals'"
    '"@/components/DeleteAccountModal"' = '"@/components/shared/modals"'
    "'@/components/DeleteAccountModal'" = "'@/components/shared/modals'"
    '"@/components/VisualMediaModalNavigationButton"' = '"@/components/shared/modals"'
    "'@/components/VisualMediaModalNavigationButton'" = "'@/components/shared/modals'"
    '"@/components/VisualMediaSlider"' = '"@/components/shared/modals"'
    "'@/components/VisualMediaSlider'" = "'@/components/shared/modals'"
    
    # Shared layouts
    '"@/components/MenuBar"' = '"@/components/shared/layouts"'
    "'@/components/MenuBar'" = "'@/components/shared/layouts'"
    '"@/components/MenuBarItem"' = '"@/components/shared/layouts"'
    "'@/components/MenuBarItem'" = "'@/components/shared/layouts'"
    '"@/components/Navbar"' = '"@/components/shared/layouts"'
    "'@/components/Navbar'" = "'@/components/shared/layouts'"
    '"@/components/TabButton"' = '"@/components/shared/layouts"'
    "'@/components/TabButton'" = "'@/components/shared/layouts'"
    '"@/components/ui/ResponsiveContainer"' = '"@/components/shared/layouts"'
    "'@/components/ui/ResponsiveContainer'" = "'@/components/shared/layouts'"
    
    # Shared misc
    '"@/components/HighlightedMentionsAndHashTags"' = '"@/components/shared/misc"'
    "'@/components/HighlightedMentionsAndHashTags'" = "'@/components/shared/misc'"
    '"@/components/TextAreaMentionItem"' = '"@/components/shared/misc"'
    "'@/components/TextAreaMentionItem'" = "'@/components/shared/misc'"
    '"@/components/TextAreaWithMentionsAndHashTags"' = '"@/components/shared/misc"'
    "'@/components/TextAreaWithMentionsAndHashTags'" = "'@/components/shared/misc'"
    '"@/components/AnalyticsTracker"' = '"@/components/shared/misc"'
    "'@/components/AnalyticsTracker'" = "'@/components/shared/misc'"
    '"@/components/LogoText"' = '"@/components/shared/misc"'
    "'@/components/LogoText'" = "'@/components/shared/misc'"
    '"@/components/Providers"' = '"@/components/shared/misc"'
    "'@/components/Providers'" = "'@/components/shared/misc'"
    '"@/components/ui/Badge"' = '"@/components/shared/misc"'
    "'@/components/ui/Badge'" = "'@/components/shared/misc'"
    '"@/components/ui/SemiBold"' = '"@/components/shared/misc"'
    "'@/components/ui/SemiBold'" = "'@/components/shared/misc'"
    '"@/components/ui/ThemeSwitch"' = '"@/components/shared/misc"'
    "'@/components/ui/ThemeSwitch'" = "'@/components/shared/misc'"
    '"@/components/ui/ToggleStepper"' = '"@/components/shared/misc"'
    "'@/components/ui/ToggleStepper'" = "'@/components/shared/misc'"
    
    # Shared UI - buttons
    '"@/components/ui/Button"' = '"@/components/shared/ui/button"'
    "'@/components/ui/Button'" = "'@/components/shared/ui/button'"
    '"@/components/ui/ButtonAnchor"' = '"@/components/shared/ui/button"'
    "'@/components/ui/ButtonAnchor'" = "'@/components/shared/ui/button'"
    '"@/components/ui/ButtonLink"' = '"@/components/shared/ui/button"'
    "'@/components/ui/ButtonLink'" = "'@/components/shared/ui/button'"
    '"@/components/ui/ButtonNaked"' = '"@/components/shared/ui/button"'
    "'@/components/ui/ButtonNaked'" = "'@/components/shared/ui/button'"
    '"@/components/ui/variants/buttonVariants"' = '"@/components/shared/ui/button"'
    "'@/components/ui/variants/buttonVariants'" = "'@/components/shared/ui/button'"
    
    # Shared UI - forms
    '"@/components/ui/TextInput"' = '"@/components/shared/ui/form"'
    "'@/components/ui/TextInput'" = "'@/components/shared/ui/form'"
    '"@/components/ui/Textarea"' = '"@/components/shared/ui/form"'
    "'@/components/ui/Textarea'" = "'@/components/shared/ui/form'"
    '"@/components/ui/Select"' = '"@/components/shared/ui/form"'
    "'@/components/ui/Select'" = "'@/components/shared/ui/form'"
    '"@/components/ui/SelectListBox"' = '"@/components/shared/ui/form"'
    "'@/components/ui/SelectListBox'" = "'@/components/shared/ui/form'"
    '"@/components/ui/Switch"' = '"@/components/shared/ui/form"'
    "'@/components/ui/Switch'" = "'@/components/shared/ui/form'"
    
    # Shared UI - date
    '"@/components/ui/DatePicker"' = '"@/components/shared/ui/date"'
    "'@/components/ui/DatePicker'" = "'@/components/shared/ui/date'"
    '"@/components/ui/DateField"' = '"@/components/shared/ui/date"'
    "'@/components/ui/DateField'" = "'@/components/shared/ui/date'"
    '"@/components/ui/DatePickerDialog"' = '"@/components/shared/ui/date"'
    "'@/components/ui/DatePickerDialog'" = "'@/components/shared/ui/date'"
    '"@/components/ui/Calendar"' = '"@/components/shared/ui/date"'
    "'@/components/ui/Calendar'" = "'@/components/shared/ui/date'"
    '"@/components/ui/CalendarCell"' = '"@/components/shared/ui/date"'
    "'@/components/ui/CalendarCell'" = "'@/components/shared/ui/date'"
    '"@/components/ui/CalendarGrid"' = '"@/components/shared/ui/date"'
    "'@/components/ui/CalendarGrid'" = "'@/components/shared/ui/date'"
    
    # Shared UI - dropdown
    '"@/components/ui/DropdownMenu"' = '"@/components/shared/ui/dropdown"'
    "'@/components/ui/DropdownMenu'" = "'@/components/shared/ui/dropdown'"
    '"@/components/ui/DropdownMenuButton"' = '"@/components/shared/ui/dropdown"'
    "'@/components/ui/DropdownMenuButton'" = "'@/components/shared/ui/dropdown'"
    '"@/components/ui/DropdownMenuItem"' = '"@/components/shared/ui/dropdown"'
    "'@/components/ui/DropdownMenuItem'" = "'@/components/shared/ui/dropdown'"
    '"@/components/ui/DropdownMenuSection"' = '"@/components/shared/ui/dropdown"'
    "'@/components/ui/DropdownMenuSection'" = "'@/components/shared/ui/dropdown'"
    
    # Shared UI - profile
    '"@/components/ui/ProfilePhoto"' = '"@/components/shared/ui/profile"'
    "'@/components/ui/ProfilePhoto'" = "'@/components/shared/ui/profile'"
    '"@/components/ui/ProfilePhotoOwn"' = '"@/components/shared/ui/profile"'
    "'@/components/ui/ProfilePhotoOwn'" = "'@/components/shared/ui/profile'"
    '"@/components/ui/FallbackProfilePhoto"' = '"@/components/shared/ui/profile"'
    "'@/components/ui/FallbackProfilePhoto'" = "'@/components/shared/ui/profile'"
    
    # Shared UI - feedback
    '"@/components/ui/Toast"' = '"@/components/shared/ui/feedback"'
    "'@/components/ui/Toast'" = "'@/components/shared/ui/feedback'"
    '"@/components/ui/ToastRegion"' = '"@/components/shared/ui/feedback"'
    "'@/components/ui/ToastRegion'" = "'@/components/shared/ui/feedback'"
    '"@/components/ui/Skeleton"' = '"@/components/shared/ui/feedback"'
    "'@/components/ui/Skeleton'" = "'@/components/shared/ui/feedback'"
    '"@/components/GenericLoading"' = '"@/components/shared/ui/feedback"'
    "'@/components/GenericLoading'" = "'@/components/shared/ui/feedback'"
    '"@/components/AllCaughtUp"' = '"@/components/shared/ui/feedback"'
    "'@/components/AllCaughtUp'" = "'@/components/shared/ui/feedback'"
    '"@/components/SometingWentWrong"' = '"@/components/shared/ui/feedback"'
    "'@/components/SometingWentWrong'" = "'@/components/shared/ui/feedback'"
    
    # Shared UI - overlay
    '"@/components/ui/Popover"' = '"@/components/shared/ui/overlay"'
    "'@/components/ui/Popover'" = "'@/components/shared/ui/overlay'"
    '"@/components/ui/ImageAnalyzingOverlay"' = '"@/components/shared/ui/overlay"'
    "'@/components/ui/ImageAnalyzingOverlay'" = "'@/components/shared/ui/overlay'"
    
    # Hook migrations - Posts
    '"@/hooks/mutations/useDeletePostMutation"' = '"@/features/posts"'
    "'@/hooks/mutations/useDeletePostMutation'" = "'@/features/posts'"
    '"@/hooks/mutations/usePostLikesMutations"' = '"@/features/posts"'
    "'@/hooks/mutations/usePostLikesMutations'" = "'@/features/posts'"
    '"@/hooks/mutations/useWritePostMutations"' = '"@/features/posts"'
    "'@/hooks/mutations/useWritePostMutations'" = "'@/features/posts'"
    '"@/hooks/usePostsSorter"' = '"@/features/posts"'
    "'@/hooks/usePostsSorter'" = "'@/features/posts'"
    
    # Hook migrations - Comments
    '"@/hooks/mutations/useCommentLikesMutations"' = '"@/features/comments"'
    "'@/hooks/mutations/useCommentLikesMutations'" = "'@/features/comments'"
    '"@/hooks/mutations/useCreateCommentMutations"' = '"@/features/comments"'
    "'@/hooks/mutations/useCreateCommentMutations'" = "'@/features/comments'"
    '"@/hooks/mutations/useUpdateDeleteCommentMutations"' = '"@/features/comments"'
    "'@/hooks/mutations/useUpdateDeleteCommentMutations'" = "'@/features/comments'"
    '"@/hooks/useLikeUnlikeComments"' = '"@/features/comments"'
    "'@/hooks/useLikeUnlikeComments'" = "'@/features/comments'"
    '"@/hooks/useUpdateDeleteComments"' = '"@/features/comments"'
    "'@/hooks/useUpdateDeleteComments'" = "'@/features/comments'"
    
    # Hook migrations - Profile
    '"@/hooks/mutations/useSessionUserDataMutation"' = '"@/features/profile"'
    "'@/hooks/mutations/useSessionUserDataMutation'" = "'@/features/profile'"
    '"@/hooks/queries/useUserQuery"' = '"@/features/profile"'
    "'@/hooks/queries/useUserQuery'" = "'@/features/profile'"
    '"@/hooks/useUpdateProfileAndCoverPhoto"' = '"@/features/profile"'
    "'@/hooks/useUpdateProfileAndCoverPhoto'" = "'@/features/profile'"
    '"@/hooks/useUpdateProfileAndCoverPhotoClient"' = '"@/features/profile"'
    "'@/hooks/useUpdateProfileAndCoverPhotoClient'" = "'@/features/profile'"
    
    # Hook migrations - Activity
    '"@/hooks/mutations/useNotificationsReadStatusMutations"' = '"@/features/activity"'
    "'@/hooks/mutations/useNotificationsReadStatusMutations'" = "'@/features/activity'"
    '"@/hooks/queries/useNotificationsCountQuery"' = '"@/features/activity"'
    "'@/hooks/queries/useNotificationsCountQuery'" = "'@/features/activity'"
    
    # Hook migrations - Follows
    '"@/hooks/mutations/useFollowsMutations"' = '"@/features/follows"'
    "'@/hooks/mutations/useFollowsMutations'" = "'@/features/follows'"
    
    # Hook migrations - Channels
    '"@/hooks/queries/useSubscribedChannelsQuery"' = '"@/features/channels"'
    "'@/hooks/queries/useSubscribedChannelsQuery'" = "'@/features/channels'"
    '"@/hooks/useVideoUpload"' = '"@/features/channels"'
    "'@/hooks/useVideoUpload'" = "'@/features/channels'"
    
    # Hook migrations - AI
    '"@/hooks/useImageModeration"' = '"@/features/ai"'
    "'@/hooks/useImageModeration'" = "'@/features/ai'"
    '"@/hooks/useModestyFilterV2"' = '"@/features/ai"'
    "'@/hooks/useModestyFilterV2'" = "'@/features/ai'"
    '"@/hooks/useNSFWDetection"' = '"@/features/ai"'
    "'@/hooks/useNSFWDetection'" = "'@/features/ai'"
}

# Get all TypeScript/TSX files
$files = Get-ChildItem -Path "src" -Recurse -Include *.ts,*.tsx | Where-Object { $_.FullName -notmatch 'node_modules' }

$totalFiles = $files.Count
$updatedFiles = 0
$currentFile = 0

foreach ($file in $files) {
    $currentFile++
    Write-Progress -Activity "Updating imports" -Status "Processing $($file.Name)" -PercentComplete (($currentFile / $totalFiles) * 100)
    
    $content = Get-Content $file.FullName -Raw
    $originalContent = $content
    
    foreach ($old in $mappings.Keys) {
        $new = $mappings[$old]
        $content = $content -replace [regex]::Escape($old), $new
    }
    
    if ($content -ne $originalContent) {
        Set-Content -Path $file.FullName -Value $content -NoNewline
        $updatedFiles++
        Write-Host "Updated: $($file.FullName)" -ForegroundColor Cyan
    }
}

Write-Progress -Activity "Updating imports" -Completed
Write-Host "`nDone! Updated $updatedFiles out of $totalFiles files." -ForegroundColor Green
