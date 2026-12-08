import CloudUpload from '@/svg_components/CloudUpload';
import UserGroup from '@/svg_components/UserGroup';
import BarChart from '@/svg_components/BarChart';

export function ChannelBenefits() {
  const benefits = [
    {
      icon: (
        <CloudUpload className="h-6 w-6 text-blue-500" />
      ),
      title: 'Upload Videos',
      description: 'Share your content with the world',
      bgColor: 'bg-blue-500/10',
    },
    {
      icon: (
        <UserGroup className="h-6 w-6 text-green-500" />
      ),
      title: 'Build Community',
      description: 'Connect with your subscribers',
      bgColor: 'bg-green-500/10',
    },
    {
      icon: (
        <BarChart className="h-6 w-6 text-purple-500" />
      ),
      title: 'Track Analytics',
      description: 'Monitor your channel growth',
      bgColor: 'bg-purple-500/10',
    },
  ];

  return (
    <div className="mt-8 grid gap-4 sm:grid-cols-3">
      {benefits.map((benefit) => (
        <div key={benefit.title} className="rounded-lg border border-border bg-card p-4 text-center">
          <div className={`mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full ${benefit.bgColor}`}>
            {benefit.icon}
          </div>
          <h3 className="font-semibold">{benefit.title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{benefit.description}</p>
        </div>
      ))}
    </div>
  );
}
