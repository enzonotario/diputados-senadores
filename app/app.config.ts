export default defineAppConfig({
  ui: {
    colors: {
      primary: "argentina",
      secondary: "cyan",
      neutral: "zinc",
    },
    // Sitio de contenido (no dashboard fixed): evitar inset-0 / overflow-hidden.
    dashboardGroup: {
      base: "relative flex flex-col min-h-dvh overflow-visible",
    },
    badge: {
      compoundVariants: [
        {
          color: "primary",
          variant: "soft",
          class:
            "!bg-argentina-100 !text-argentina-900 dark:!bg-argentina-900/50 dark:!text-argentina-100",
        },
        {
          color: "success",
          variant: "soft",
          class:
            "!bg-teal-100 !text-teal-900 dark:!bg-teal-900/50 dark:!text-teal-100",
        },
        {
          color: "warning",
          variant: "soft",
          class:
            "!bg-amber-100 !text-amber-950 dark:!bg-amber-900/50 dark:!text-amber-100",
        },
        {
          color: "secondary",
          variant: "soft",
          class:
            "!bg-cyan-100 !text-cyan-950 dark:!bg-cyan-900/50 dark:!text-cyan-100",
        },
        {
          color: "info",
          variant: "soft",
          class:
            "!bg-blue-100 !text-blue-950 dark:!bg-blue-900/50 dark:!text-blue-100",
        },
        {
          color: "error",
          variant: "soft",
          class:
            "!bg-red-100 !text-red-950 dark:!bg-red-900/50 dark:!text-red-100",
        },
        {
          color: "neutral",
          variant: "soft",
          class:
            "!bg-zinc-100 !text-zinc-800 dark:!bg-zinc-800 dark:!text-zinc-100",
        },
        {
          size: "xs",
          class: "text-[10px]",
        },
      ],
    },
    tabs: {
      slots: {
        trigger: [
          "group relative inline-flex items-center min-w-0 data-[state=inactive]:text-muted hover:data-[state=inactive]:not-disabled:text-highlighted font-medium disabled:cursor-not-allowed disabled:opacity-75",
          "transition-colors cursor-pointer",
        ],
      },
      variants: {
        variant: {
          link: {
            list: "border-default p-0",
            indicator: "rounded-none",
            trigger:
              "rounded-none in-[[data-slot=list]:not(:has([data-slot=indicator]))]:data-[state=active]:after:content-[''] in-[[data-slot=list]:not(:has([data-slot=indicator]))]:data-[state=active]:after:absolute in-[[data-slot=list]:not(:has([data-slot=indicator]))]:data-[state=active]:after:rounded-none",
          },
        },
        size: {
          xs: {
            trigger: "px-3 py-2 text-xs gap-1.5",
            leadingIcon: "size-3.5",
          },
          sm: {
            trigger: "px-3.5 py-2 text-sm gap-2",
            leadingIcon: "size-4",
          },
          md: {
            trigger: "px-4 py-2.5 text-sm gap-2",
            leadingIcon: "size-4",
          },
        },
      },
      compoundVariants: [
        {
          orientation: "horizontal",
          variant: "link",
          class: {
            list: "border-b border-default",
            indicator: "bottom-0 h-0.5",
            trigger:
              "in-[[data-slot=list]:not(:has([data-slot=indicator]))]:data-[state=active]:after:inset-x-0 in-[[data-slot=list]:not(:has([data-slot=indicator]))]:data-[state=active]:after:bottom-0 in-[[data-slot=list]:not(:has([data-slot=indicator]))]:data-[state=active]:after:h-0.5",
          },
        },
        {
          color: "primary",
          variant: "link",
          class: {
            indicator: "bg-primary-500 dark:bg-primary-400",
            trigger: [
              "data-[state=active]:text-primary-600 dark:data-[state=active]:text-primary-300 outline-primary/25 focus-visible:outline-3",
              "in-[[data-slot=list]:not(:has([data-slot=indicator]))]:data-[state=active]:after:bg-primary-500 dark:in-[[data-slot=list]:not(:has([data-slot=indicator]))]:data-[state=active]:after:bg-primary-400",
            ],
          },
        },
      ],
      defaultVariants: {
        color: "primary",
        variant: "link",
      },
    },
  },
});
