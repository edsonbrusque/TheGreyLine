# deploy.local.example.ps1 - the server-specific settings deploy.ps1 needs.
#
# Copy this file to deploy.local.ps1 (gitignored) and fill in your values.
# deploy.ps1 loads it and stops if it is missing or a value is empty.

# SSH host alias of the web server, as defined in ~/.ssh/config.
$VpsAlias = 'my-server'

# The site's docroot on that server; the app goes into "$Docroot/thegreyline".
$Docroot = '/var/www/html'

# Local copy of the assembled docroot (the source of truth a whole-site
# deploy is made from); the build is mirrored into "$MirrorRoot\thegreyline".
$MirrorRoot = 'C:\path\to\local\docroot'
