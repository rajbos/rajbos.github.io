---
layout: post
title: "Setup an internal GitHub Actions Marketplace"
date: 2021-10-14
tags: [GitHub, GitHub Actions, Marketplace, Governance, Internal, Security]
description: "How I set up an internal GitHub Actions marketplace: fork or mirror the actions you trust, review updates, and let your engineers find the approved ones."
---

One of the best practices of using GitHub Actions is to [fork the actions](/blog/2021/02/06/GitHub-Actions-Forking-Repositories) that you want to use to your internal actions organization. I often use `organizationname-actions` for that, just like I am doing for my own personal setup here: [rajbos-actions](https://github.com/rajbos-actions). For an enterprise, a separate mirror can also be a better fit than a fork, depending on how you want to manage versions and visibility.

After forking the repositories I always get the question:

* What now?
* How do we handle internal discovery?
* How can we have a process that gives our engineers control over the actions that we use?
* How can we do all this in a secure way?
* Can we automate this process? How do I stay up to date with the parent repository?

This post describes my way of working, and how I set up a GitHub Actions Marketplace.

![Image of the Actions Marketplace](/images/2021/20211014/20211014_Marketplace.png)

The reasons for forking are [plentiful](/blog/2021/02/06/GitHub-Actions-Forking-Repositories), for example:
- Keep a copy of the action available for your production organization (since the runner downloads actions when a job runs)
- Have a formal moment in your organization that marks the end of a security check on the actions' source code (very important!)
- Have a central location for all the actions that can be used inside your production organization (combines nicely with the next item)
- Block actions from the marketplace from being used in your production organization (see item above)

Want to know more? Check out a previous user group session on it [here](/blog/2021/05/28/Solidify-show-Using-GitHub-Actions-Securely) or my 2021 session on [GitHub Universe 2021](/blog/2021/10/27/GitHub-Universe-Session)!

## Fork or mirror?

A fork keeps the GitHub relationship with the upstream repository, which makes it convenient to contribute fixes back. It also lets me maintain my own changes and decide when to bring upstream changes in. A [mirror is a separate repository](https://docs.github.com/en/repositories/creating-and-managing-repositories/duplicating-a-repository), so I need to manage upstream tracking and contributions myself. It gives me a separate copy when I don't want a fork relationship. For example, a fork of a public repository is public; a separate copy can use a different visibility, subject to your policies and the action's license.

For either approach, I want to review and promote specific upstream commits, rather than automatically publish every upstream change to production. Consumers should reference the approved copy by a [full commit SHA](https://docs.github.com/en/actions/reference/security/secure-use#using-third-party-actions), not a mutable branch or tag. Protect who can update the copy and its approved refs, and review updates before changing the SHA in consuming workflows. An unconditional `git push --mirror` can overwrite or delete refs in the destination, so it doesn't fit a promotion process that keeps local changes or approved refs there.

The copy controls the action repository's code at that SHA. It doesn't automatically pin everything the action uses: a composite action can reference other actions, a container action can use an external image, and action code can download tools or packages at runtime. Review those references as well. Depending on the action, you may be able to change an input or configuration to use an internal package registry, image registry, or tool download location. Otherwise you may need to modify and maintain your copy, pin or vendor dependencies, and rebuild a JavaScript bundle or container image. A lockfile alone doesn't change an already-built bundle or stop runtime downloads.

Runner network controls can restrict or redirect downloads where you control the network, but the action has to support the alternative or be changed to use it. Test the result with the intended runner and network rules. An Actions allowlist governs `uses:` references; it doesn't inspect or block arbitrary downloads made by a shell command or action code.

Having a copy also reduces the impact of an upstream repository being removed or an upstream tag changing. It isn't a complete availability guarantee: GitHub, the runner, the internal repository and its permissions, registries, downloaded tools, and external services can still be unavailable. Keep backups and test recovery, and account for those dependencies when deciding what needs to be available during an outage.

After setting the internal marketplace up (see below) that will host the 'blessed' actions, we also need to restrict what production workflows can use. You have control over this in the organization settings:

![Screenshot of actions permissions in GitHub](/images/2021/20211014/20211014_Limit.png)

Check the current [organization and enterprise Actions policies](https://docs.github.com/en/enterprise-cloud@latest/organizations/managing-organization-settings/disabling-or-limiting-github-actions-for-your-organization) for your setup. An enterprise-wide allowance can include actions from other enterprise repositories, so it isn't by itself an approval list for the copies in the marketplace. Restrict who can publish actions and use the policy options available to your organization alongside review and SHA pinning.

# Internal Actions Marketplace
The reason for having an internal actions marketplace is to have a central location for all the actions that can be used inside our production organization. This is to prevent any actions from the public marketplace from being used in our production organization, without being checked for security risks first.

![Organization setup example from above](/images/2021/20211014/20211014_Organizations.png)

## Separate the organizations

For an enterprise I would separate the action copies from the automation that manages them:

- The hosting organization contains the approved copies. Disable GitHub Actions for its repositories in **Settings > Actions > General** so upstream workflow files don't run there. This stops workflows in the hosting repositories; it does not stop a workflow in another organization from consuming an action from a hosting repository, provided its access and the consumer's Actions policy allow it.
- An administration organization runs trusted workflows for requests, review, promotion, and the marketplace. Give those workflows only the access they need to update the hosting repositories. The marketplace data collection and publishing workflows described below need a place to run, so they can't run in the disabled hosting organization as-is.
- A separate sandbox organization can be useful for scanning and testing candidate versions before promotion. Treat the candidate as untrusted code: use isolated runners, limited credentials, and network restrictions appropriate to the test. A separate organization alone doesn't provide runner or network isolation.

For non-public copies, configure the hosting repository's [Actions access settings for the enterprise](https://docs.github.com/en/actions/how-tos/reuse-automations/share-with-your-enterprise). GitHub also documents visibility restrictions: private actions can be consumed by private repositories, while internal actions can be consumed by internal or private repositories. Public repositories can't consume those non-public actions. Sharing a private action can also expose information through workflow logs to outside collaborators on consuming repositories. Check the rules for your GitHub product and visibility before choosing a layout.

Disabling Actions in the hosting organization also means a CodeQL workflow in an action copy won't run there. Run workflow-based scanning in the sandbox or another controlled environment instead, and decide separately how to collect dependency and security alerts. The separate organizations and promotion process are a design for an enterprise setup; the example request project below doesn't implement all of it.

## Guidelines for the actions organization
1. DevOps Engineers own the copies and their updates
1. Before promoting actions there is a full security review
1. Requests for adding actions go through an internal repository by adding issues
1. Setup an internal marketplace to discover the internal actions
1. Have a communication plan on new actions, for example by having an inner source sharing platform (newsletter?)

# Full marketplace process
The process for adding actions to the marketplace is as follows:
1. User finds an action on the marketplace
1. Request through an issue to include it
1. Manual security validation
1. Issue gets labeled `security-check`
1. Security validation on the issue (scan the source repo)
1. Decide on the risk of copying the action and using it
1. Sign off by security team [optional, can be handled by the next step]
1. Issue gets labeled `security-approved`
1. Fork or mirror it and own the maintenance
1. Share fixes back to the parent repo

## Request through an issue to include it
I've setup a (start of a) example project [github-actions-requests](https://github.com/rajbos/github-actions-requests) that is used to request actions to be added to the internal marketplace.

To do so:
* a user needs to create an issue in a specifically setup repository, describing the action and the reason for requesting it. It helps if they already have an example repo for which they would like to use it.
* a DevOps engineer with a security mindset / background checks out the actions repository and reviews the code (see more below)
* after the initial and manual check, the engineer labels the issue with `security-check`
* an automated security check on the action repository, with results in the issue (security scores for example), is part of the intended process

## Manual security validation
A DevOps engineer can check out the actions repository and review the code. This is done by:
- looking at the setup of the action: is it JavaScript, Typescript or using a Docker container?
- is the action only doing what it is meant to do?
- does the action read files from disk outside of the work folder? (e.g. your ssh keys)
- does the action read any environment variables?
- what does it do with all the information it has access to? (e.g. does it sent is out to an external endpoint?)
- does it use the [GitHub Token](https://docs.github.com/en/actions/security-guides/automatic-token-authentication) for anything? If so, is it safe?
- does it support GitHub Enterprise Server (GHES) if you need it? (e.g. does it use the `github.com` domain for anything, or does it use the `GITHUB_API_URL` environment variable?)

## Security validation
For the security validation you can use your own internal setup. You need something that runs a [Software Composition Analysis (SCA)](https://wiki.owasp.org/images/b/bd/Software_Composition_Analysis_OWASP_Stammtisch_-_Stanislav_Sivak.pdf) scan and from that get security alerts for any dependencies that have them.

There are lots of tools available for this, for example [Black Duck](https://www.synopsys.com/software-integrity/security-testing/software-composition-analysis.html) or [White Source](https://www.whitesourcesoftware.com/resources/blog/software-composition-analysis/). GitHub already has [Dependabot](https://github.blog/2020/2020-06-01-keep-all-your-packages-up-to-date-with-dependabot/#stop-using-vulnerable-dependencies-dependabot-alerts-and-security-updates) available that can be used for free on public repos. My example forks of public repositories are public too; check feature availability and configuration for private or internal copies.

For our final setup I want to have it automated as much as we can, so I'll be describing that process here. After the initial validation is completed and satisfies internal requirements, I want to label the repository with `security-validation` and run automated security validation on it. More on that below, but I am setting that up as well in the [example repo here](https://github.com/rajbos/github-actions-requests).
I want to add the results from the checks to the issue as badges from the different systems, with deep links into those systems to check the analysis. That can then be used for the final checks.

### Dependabot
For Software Composition Analysis, we can use Dependabot to scan the actions source code for the packages that it uses. You can see the results of one of my actions in the repositories [Dependency Graph](https://github.com/rajbos/github-action-load-available-actions/network/dependencies):

![Screenshot of the dependency graph](/images/2021/20211014/20211014_DependencyGraph.png)

Here you find the direct dependencies (in this case from the `packages.json` file of the repository) and all the 'transient' dependencies. A transient dependency is a dependency used by one of your direct dependencies. And since the transient dependency can have its own dependencies... it can be a long list. This is why some research shows that 70% of the code you deploy, was never created by you, but pulled in through a dependency. This is of course why a Software Composition Analysis (SCA) is so important to know about the dependencies that you have and match them to a known vulnerability database, also called a 'Common Vulnerabilities and Exposures' or 'CVE'. Some examples of these databases are the [National Vulnerability Database from NIST](https://nvd.nist.gov/) or the [CVE database from Mitre](https://cve.mitre.org/).

GitHub has its own [GitHub Advisory Database](https://github.com/advisories) as well, with lots of vulnerabilities listed in it:

![Screenshot of GitHub Advisory Database](/images/2021/20211014/20211014_GH_Advisories.png)

### Security Advisories
Dependabot can generate alerts for known vulnerabilities in supported dependencies found in the dependency graph. It can also generate pull requests to update vulnerable packages. The graph and alerts aren't a complete inventory of runtime downloads or bundled code, so review those separately. You can apply fixes in your copy and propose them to the upstream repository.

In this setup we can use the findings from the Dependabot scan to validate if we can use the action without large vulnerabilities in the packages used.

### CodeQL
[CodeQL](https://codeql.github.com/) is a tool that can be used to scan the actions source code for vulnerabilities and available for free on public repositories, which our forks are. You configure it as a workflow like I've done [here](https://github.com/rajbos/github-action-load-available-actions/blob/main/.github/workflows/codeql-analysis.yml). It will use action minutes for its execution.

Be aware that it by default scans the entire repository. In my case, I have a Typescript based action. That means that the Typescript is transpiled to JavaScript and then uploaded to the repository. So CodeQL will then scan everything. This meant that I found an [issue](https://github.com/moment/moment/issues/5946) in `moment.js` through the JavaScript in the repository. Only checking the Typescript code doesn't find that for example of course, since it is not in that part of the code.

The CodeQL workflow will upload its scan results to GitHub, that can be found by going to 'Security' and then 'Code scanning alerts':
![Screenshot of the scanning alert on the JavaScript code](/images/2021/20211014/20211014_SecurityAlert.png)

You can then review the vulnerability listed and check the recommendation.
##### Note: finding the source of the code vulnerability in the JavaScript code can be very hard. Transpile your Typescript with the [inlineSourceMap](https://www.typescriptlang.org/tsconfig#inlineSourceMap) setting to make it easier to find the actual Typescript / dependency source.

### Container scanning
Since the Actions can also be run as a container, we need to check those dependencies as well. That means scanning the container from the image setting in the [action.yaml](https://docs.github.com/en/actions/creating-actions/creating-a-docker-container-action#creating-an-action-metadata-file). This setting can also refer to a Dockerfile in the root of the repository:

{% raw %}
``` yaml
# action.yml
name: 'Hello World'
description: 'Greet someone and record the time'
inputs:
  who-to-greet:  # id of input
    description: 'Who to greet'
    required: true
    default: 'World'
outputs:
  time: # id of output
    description: 'The time we greeted you'
runs:
  using: 'docker'
  image: 'Dockerfile'
  args:
    - ${{ inputs.who-to-greet }}
```
{% endraw %}

Scanning the containers can be done by using something like [Trivy](https://github.com/aquasecurity/trivy) or [Anchore](https://github.com/anchore/anchore-engine).

## Security approved
When you have done all the security checks, you can formally approve the action and onboard it to the actions organization. My intended process for a `security-approved` label is to trigger a workflow that:
- Copies the approved version to the `organization-actions` organization
- Updates the issue with that information
- Closes the issue since the request has been fulfilled

That approval and promotion flow is a goal, not a feature to assume the example project already provides. Its described implementation status is at the end of this post.

## Own the maintenance
Now that we have copied the action, it's up to us to maintain it, review changes from upstream and fix any issues that might arise (and send those back to the parent repo!). Keeping a fork up to date with incoming changes is something that I blogged about earlier [here](/blog/2021/02/06/GitHub-Actions-Forking-Repositories).

We also need a process to review new dependency and code scanning alerts, rerun scans, and promote fixes. If workflows are disabled in the hosting organization, that scanning needs to happen elsewhere as described above.

# Internal marketplace
Now that we have all that setup, we need to have a good way to discover the actions that are available within our actions organization. We can use the default repo overview page, but that doesn't feel very user friendly. We want a searchable list of actions, with more information then the default repository description. Since there is nothing available out of the box, I created something myself.

![Screen shot of internal marketplace at https://rajbos-actions.github.io/actions-marketplace/](/images/2021/20211014/20211014_Marketplace.png)

With the setup from [actions-marketplace](https://github.com/rajbos/actions-marketplace) I've created an actions marketplace out of the box: you can fork it, configure it and use [GitHub Pages](https://guides.github.com/features/pages/) to host your website. With it your internal users have a central place to search for internal actions. I also want to include links in it to the internal workflows that use the actions, so you can find examples easily. For the Marketplace maintainers, this will also give them a way to track the actions internal usage: if the action is no longer used in any workflow, you might want to remove it from the Marketplace and save you some maintenance work.

## Setup the Marketplace
The marketplace repo has been setup with three main components:

1. [Gathering the available actions repositories in an organization](/blog/2021/12/04/github-actions-marketplace)
1. Gather the **used** actions from an organization
1. Host the marketplace with GitHub Actions to display the info from the previous steps

### Gathering the available actions repositories in an organization
The [`get-action-data.yml`](https://github.com/rajbos/actions-marketplace/blob/main/.github/workflows/get-action-data.yml) workflow loads all the repositories from an organization it has access to, checks the root directory for an `action.yml` or `action.yaml` file and parses it for information. The result will be a json file stored in the target repository with a specific branch named `gh-pages`.

### Gather the used actions from an organization
The [`get-action-usages.yml`](https://github.com/rajbos/actions-marketplace/blob/main/.github/workflows/get-action-usages.yml) workflow loads all the repositories from an organization (can be a different one then the other step) it has access to, checks the workflows directory for all files with a `.yml` extension and parses it for information. The result will be a json file stored in the target repository with a specific branch named `gh-pages`.


# Summary
In this post I've given you a way to get started with an Internal Marketplace for GitHub Actions, to take back responsibility for the usage and maintenance of the actions. I also shown how to incorporate some security checks and some examples of setting all this up.

Got any feedback or more questions on how to set things up? Please let me know!

###### Note: the [github-actions-requests](https://github.com/rajbos/github-actions-requests) example repository was a work in progress when I wrote this post.

## Example project status
At the time I wrote this post, the `github-actions-requests` example:
* is triggered by labeling the issue
* searches for a uses statement in the last comment of the issue
* if found, it forks the repository to the `organization-actions` organization (hardcoded in the workflow at the moment)
* adds a CodeQL workflow file to the forked repository

The example added the CodeQL workflow to the fork, which assumes workflows can run there. With Actions disabled in the hosting organization, the CodeQL workflow needs to run in a separate scanning environment instead. The example's fork automation doesn't implement the mirror, isolated scanning, or approved-version promotion process described above.
