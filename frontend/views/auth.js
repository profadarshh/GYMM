import { root, role, btn, field, form, panel, line, brand, pw, newPw, esc } from '../views/components.js'
import { gym } from '../models/session.js'
export function login() {
  const activation = location.hash.startsWith('#activation='),
    setup = activation || location.hash.startsWith('#reset=')
  root.innerHTML =
    '<main class="signin"><aside class="signin-story"><p class="eyebrow">' + esc(gym?.name || 'YOUR GYM') + '</p><h2>Make room<br>for stronger.</h2><p>Your membership, your progress, your next session.<br>All in one place.</p><div class="story-footer">SHOW UP. BUILD STRENGTH. REPEAT.</div></aside>' +
    panel(
      brand(),
      setup
        ? '<h1>Set your password</h1>' +
            form(
              'auth/setup',
              (activation ? pw('temp', 'Temporary password') : '') + newPw(),
              'Update password',
            )
        : '<h1>' +
            (role === 'admin' ? 'Owner' : 'Member') +
            ' sign in</h1>' +
            form(
              'auth/login',
              field('email', 'Email address', '', 'email') +
                pw('password', 'Password') +
                '<label class="check"><input type="checkbox" name="remember">Remember me</label>',
              'Sign in',
            ) +
            line(
              btn('Forgot password?', 'forgot'),
              '<a href="/?portal=' + (role === 'admin' ? 'member">Member' : 'admin">Owner') + ' sign in</a>',
            ),
    ) +
    '</main>'
}
