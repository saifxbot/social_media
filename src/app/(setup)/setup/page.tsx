import { EditProfileForm } from '@/components/profile';
import { ResponsiveContainer } from '@/components/shared/layouts';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Amanah | Setup Profile',
};

export default function Page() {
  return (
    <ResponsiveContainer className="mx-auto my-4 px-4 md:px-0">
      <h1 className="mb-1 text-3xl font-bold">Welcome to Amanah!</h1>
      <p className="mb-4 text-muted-foreground">
        Please setup your profile to proceed, only the <b>name</b> and <b>username</b> fields are required.
      </p>
      <EditProfileForm redirectTo="/feed" />
    </ResponsiveContainer>
  );
}
