import { renderToStaticMarkup } from 'react-dom/server';

jest.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
jest.mock('next-auth/react', () => ({ useSession: jest.fn() }));
jest.mock('@/components/shared/report/ReportDialog', () => ({ ReportDialog: () => null }));

import { useSession } from 'next-auth/react';
import { ReportCommentButton } from '@/components/shared/report/ReportCommentButton';

const render = () => renderToStaticMarkup(<ReportCommentButton commentId={1} authorId="author" />);

describe('ReportCommentButton', () => {
  it("shows Report on someone else's comment", () => {
    (useSession as jest.Mock).mockReturnValue({ data: { user: { id: 'viewer' } } });
    expect(render()).toContain('report');
  });

  it("is hidden on the viewer's own comment", () => {
    (useSession as jest.Mock).mockReturnValue({ data: { user: { id: 'author' } } });
    expect(render()).toBe('');
  });

  it('is hidden for logged-out viewers', () => {
    (useSession as jest.Mock).mockReturnValue({ data: null });
    expect(render()).toBe('');
  });
});
