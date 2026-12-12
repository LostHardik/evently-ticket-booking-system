export interface RegistrationDetails {
  name: string
  email: string
  password: string
}

interface RegisterFormProps {
  onSubmit: (details: RegistrationDetails) => void | Promise<void>
  isSubmitting?: boolean
  error?: string | null
}

export default function RegisterForm(props: RegisterFormProps) {
  void props
  return <form />
}
