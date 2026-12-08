# AI Feature

## Overview

Manages AI-powered features including content suggestions, moderation, and intelligent recommendations.

## Structure

```
ai/
├── hooks/
│   └── useAIPostSuggestions.ts    # AI post content suggestions
└── README.md
```

## Hooks

### `useAIPostSuggestions`

Generates AI-powered post content suggestions based on Islamic topics and user preferences.

**Usage:**

```typescript
import { useAIPostSuggestions } from '@/features/ai';

const { suggestions, generateSuggestions, isLoading, error, approveSuggestion } = useAIPostSuggestions();

// Generate suggestions
await generateSuggestions({
  category: 'quran',
  tags: ['tafsir', 'surah-baqarah'],
  tone: 'educational',
});

// Use a suggestion
approveSuggestion(0); // Automatically creates post
```

**Features:**

- Islamic content generation
- Category-based suggestions (Quran, Hadith, Fiqh, etc.)
- Tag-based filtering
- Tone customization
- Multi-language support
- Context-aware suggestions

**Categories:**

- Quran & Tafsir
- Hadith
- Fiqh (Islamic Jurisprudence)
- Islamic History
- Contemporary Issues
- Ramadan & Special Occasions
- Interfaith Dialogue

## Related Components

- `@/components/ai` - AIPostSuggestions component

## API Routes

- `POST /api/ai/generate-post` - Generate post suggestions
- `POST /api/ai/moderate-content` - Content moderation
- `POST /api/ai/suggest-tags` - Suggest hashtags

## AI Features

### Content Generation

- **Islamic Content**: Generates authentic Islamic content
- **Scholarly Sources**: References verified sources
- **Multiple Languages**: Supports Arabic and English
- **Context-Aware**: Considers user's previous posts

### Content Moderation

- **NSFW Detection**: Automatic content filtering
- **Hate Speech**: Detection and flagging
- **Appropriateness**: Islamic content guidelines
- **Auto-flagging**: Suspicious content review

### Smart Suggestions

- **Hashtag Suggestions**: AI-powered hashtag recommendations
- **Related Topics**: Suggest related Islamic topics
- **Trending Topics**: Context from trending discussions

## Configuration

### AI Models

- Content Generation: GPT-4 / Claude
- Moderation: Custom NSFW model
- Language: Multilingual BERT

### Rate Limits

- Free tier: 10 suggestions/day
- Premium: 50 suggestions/day
- Cooldown: 30 seconds between requests

## State Management

- Query keys: `['ai-suggestions']`
- Suggestion caching (5 minutes)
- Loading states
- Error handling

## Usage Flow

1. User selects category/tags
2. AI generates 3-5 suggestions
3. User previews suggestions
4. User approves suggestion
5. Post created automatically
6. Analytics tracked

## Analytics Events

- `ai_suggestion_generated`
- `ai_suggestion_approved`
- `ai_suggestion_rejected`
- `ai_moderation_flagged`

## Islamic Content Guidelines

- Sources from Quran and authentic Hadith
- Respects different Islamic schools of thought
- Avoids controversial topics
- Scholarly references when applicable
- Balanced and moderate perspectives

## Error Handling

- API rate limit errors
- Content policy violations
- Network errors
- Timeout handling

## Dependencies

- `@/hooks/useCreatePostModal` - Post creation integration
- `@/hooks/useToast` - Notifications
- `@/lib/aiPrompts` - Prompt templates
- OpenAI/Anthropic API - AI generation

## Future Enhancements

- Video content suggestions
- Image generation for posts
- Voice-to-text for posts
- Translation services
- Smart reply suggestions
