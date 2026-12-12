export interface LoginCredentials {
  email: string
  password: string
}

interface LoginFormProps {
  onSubmit: (credentials: LoginCredentials) => void | Promise<void>
  isSubmitting?: boolean
  error?: string | null
}

export default function LoginForm(props: LoginFormProps) {
  void props
  return <form />
}
