import { useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, LayoutGrid, Palette, Sparkles, X } from 'lucide-react'

type OnboardingWizardProps = {
  editMode: boolean
  onEnableLayoutMode: () => void
  onOpenWidgetGallery: () => void
  onOpenBackgroundSettings: () => void
  onDismiss: () => void
}

type WizardStep = {
  id: 'layout' | 'widgets' | 'background'
  eyebrow: string
  title: string
  description: string
  actionLabel: string
  icon: typeof LayoutGrid
  onAction: () => void
}

const OnboardingWizard = ({
  editMode,
  onEnableLayoutMode,
  onOpenWidgetGallery,
  onOpenBackgroundSettings,
  onDismiss,
}: OnboardingWizardProps) => {
  const steps: WizardStep[] = [
    {
      id: 'layout',
      eyebrow: 'Step 1',
      title: 'Turn on layout mode to move widgets',
      description:
        'Use the Layout control in the top-right corner to reveal drag handles and rearrange your setup without leaving the page.',
      actionLabel: editMode ? 'Layout mode is on' : 'Enable layout mode',
      icon: LayoutGrid,
      onAction: onEnableLayoutMode,
    },
    {
      id: 'widgets',
      eyebrow: 'Step 2',
      title: 'Add the widgets you actually want',
      description:
        'Open Settings, jump to Widgets, and add cards like weather, stocks, todo lists, or chat to build out the page.',
      actionLabel: 'Open widget gallery',
      icon: Sparkles,
      onAction: onOpenWidgetGallery,
    },
    {
      id: 'background',
      eyebrow: 'Step 3',
      title: 'Swap the background any time',
      description:
        'Your first run starts with a random Webb image. Open Appearance to pick another space scene, a gradient, or a different gallery.',
      actionLabel: 'Open background browser',
      icon: Palette,
      onAction: onOpenBackgroundSettings,
    },
  ]

  const [stepIndex, setStepIndex] = useState(0)
  const activeStep = steps[stepIndex]
  const Icon = activeStep.icon
  const isLastStep = stepIndex === steps.length - 1

  return (
    <motion.aside
      className="onboarding-wizard"
      data-e2e="onboarding-wizard"
      initial={{ opacity: 0, y: 18, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 18, scale: 0.98 }}
      transition={{ duration: 0.24, ease: 'easeOut' }}
      aria-label="First run setup guide"
    >
      <div className="onboarding-shell">
        <div className="onboarding-header">
          <div>
            <span className="onboarding-kicker">Quick setup</span>
            <h2 className="onboarding-title">Set up your new tab in under a minute</h2>
          </div>

          <button
            type="button"
            className="onboarding-dismiss"
            data-e2e="onboarding-dismiss"
            onClick={onDismiss}
            aria-label="Dismiss onboarding"
          >
            <X size={16} />
          </button>
        </div>

        <div className="onboarding-progress" aria-label="Onboarding progress">
          {steps.map((step, index) => (
            <button
              key={step.id}
              type="button"
              className={`onboarding-step-chip ${index === stepIndex ? 'active' : ''}`}
              data-e2e={`onboarding-step-${step.id}`}
              aria-pressed={index === stepIndex}
              onClick={() => setStepIndex(index)}
            >
              <span>{index + 1}</span>
              {step.id}
            </button>
          ))}
        </div>

        <div className="onboarding-card">
          <div className="onboarding-card-icon" aria-hidden="true">
            <Icon size={22} />
          </div>

          <div className="onboarding-copy">
            <span className="onboarding-step-label">{activeStep.eyebrow}</span>
            <h3 className="onboarding-card-title">{activeStep.title}</h3>
            <p className="onboarding-card-description">{activeStep.description}</p>
          </div>
        </div>

        <div className="onboarding-actions">
          <button
            type="button"
            className="onboarding-primary"
            data-e2e={`onboarding-action-${activeStep.id}`}
            onClick={activeStep.onAction}
          >
            {activeStep.actionLabel}
          </button>

          <div className="onboarding-nav">
            <button
              type="button"
              className="onboarding-nav-button"
              data-e2e="onboarding-back"
              onClick={() => setStepIndex((previous) => Math.max(0, previous - 1))}
              disabled={stepIndex === 0}
            >
              <ChevronLeft size={15} />
              Back
            </button>

            {isLastStep ? (
              <button
                type="button"
                className="onboarding-nav-button onboarding-finish"
                data-e2e="onboarding-finish"
                onClick={onDismiss}
              >
                Finish
              </button>
            ) : (
              <button
                type="button"
                className="onboarding-nav-button"
                data-e2e="onboarding-next"
                onClick={() => setStepIndex((previous) => Math.min(steps.length - 1, previous + 1))}
              >
                Next
                <ChevronRight size={15} />
              </button>
            )}
          </div>
        </div>
      </div>
    </motion.aside>
  )
}

export default OnboardingWizard
