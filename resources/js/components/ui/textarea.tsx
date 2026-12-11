import * as React from 'react';

import { cn } from '@/lib/utils';

/** Campo de texto de varias líneas con el mismo estilo que <Input>. */
const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<'textarea'>>(({ className, ...props }, ref) => {
    return (
        <textarea
            className={cn(
                'border-input bg-card placeholder:text-muted-foreground hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-ring/20 dark:bg-background/60 flex min-h-[60px] w-full rounded-md border px-3 py-1.5 text-base shadow-xs transition-[border-color,box-shadow] duration-150 focus-visible:ring-3 focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
                className,
            )}
            ref={ref}
            {...props}
        />
    );
});

Textarea.displayName = 'Textarea';

export { Textarea };
