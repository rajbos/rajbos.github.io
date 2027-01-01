---
layout: post
title: "Azure DevOps Pipeline for GitHub Open Source Projects"
date: 2018-09-10
tags: [Azure DevOps, Azure Pipelines, GitHub, Open Source, CI/CD]
description: "Walk through setting up a free Azure DevOps Pipeline for a GitHub open source project, including YAML configuration, status badges, and email notifications."
---

Microsoft [announced](https://azure.microsoft.com/en-us/blog/introducing-azure-devops/?WT.mc_id=DOP-MVP-5003719) today that they have a 'new' product: Azure DevOps! With that announcement came another one: Azure DevOps pipelines for GitHub open source projects with unlimited minutes! I wanted to see what the integration with GitHub would look like, so I tried it out.

Note: of course, you could already create pipelines for GitHub repo's, but only inside of a VSTS account and not **with unlimited build/release minutes!** If you had you own private agent installation, you could build with that.

Now all open source projects can utilize the Azure DevOps pipelines!

Here are the steps you'd take to add a new pipeline from a GitHub repository.

From your GitHub repo, go to `MarketPlace` and search for Azure. The marketplace entry is named `Azure Pipelines`:   
![GitHub Marketplace search for azure with Azure Pipelines as the only result](/images/2018/20180910/2018_09_10-01-GitHub-Marketplace.png)  

Click on `Set up a plan`:  
![Azure Pipelines page in the GitHub Marketplace with the Set up a plan button](/images/2018/20180910/2018_09_10-02-Setup-a-plan.png)  

Choose `Free`:  
![Pricing and setup section with the Free plan selected and the Install it for free button](/images/2018/20180910/2018_09_10-03-Azure-Pipelines.png)  

Choose to what repositories you want to enable a pipeline for. I have picked a [.NET tool](https://github.com/rajbos/VSTSClient) that I created to talk to VSTS.  

One more authentication in GitHub to make sure you have the rights to enable the market place integration and you get send to Azure DevOps.   
![Install Azure Pipelines dialog: all repositories or only select repositories, and the requested permissions](/images/2018/20180910/2018_09_10-04-Installing-Azure-Pipelines.png)  

You are now in an editor to setup a new Azure DevOps account. If you already have one, you can choose that: 
![Setup your Azure Pipelines project form asking for an Azure DevOps organization and a project name](/images/2018/20180910/2018_09_10-05-Create-Azure-DevOps-project.png)  
Next, Azure DevOps starts creating your project.   
![Azure DevOps message Creating your project with a loading spinner](/images/2018/20180910/2018_09_10-06-Signup.png)  

It will ask you which repository you want to use.  
![New pipeline wizard at the Repository step, listing the GitHub repository rajbos/VSTSClient](/images/2018/20180910/2018_09_10-07-New-pipeline-Pipelines.png)     
It detects the kind of project in the repository and gives you a default option based on that. You can choose other options, but I'll just go with the .NET desktop build for this project, because that is what this project is.  
![New pipeline wizard at the Template step, recommending the .NET Desktop template](/images/2018/20180910/2018_09_10-08-New-pipeline-Pipelines.png)

A yaml file is created for your (named `azure-pipelines.yml`) which will be saved inside of your repository: that also means you now have a two-way binding between GitHub and Azure DevOps: it can also write changes back to the GitHub repository. 
![Generated azure-pipelines.yml with a VS2017 pool, NuGet restore, VSBuild and VSTest tasks](/images/2018/20180910/2018_09_10-10-New-pipeline.png)  

`Save and run` does exactly what is says, and if left with the default setting, will commit the new yml file to the chosen repository:    
![Save and run dialog that commits azure-pipelines.yml directly to the master branch](/images/2018/20180910/2018_09_10-11-New-pipeline.png)  
Now we have a running pipeline (free of charge! how nice is that!).    
![First build 20180910.1 of rajbos.VSTSClient starting, with an agent ready for the job](/images/2018/20180910/2018_09_10-11-Running.png)  

After the build is done and it succeeded, you get a summary page:  
![Build 20180910.1 of rajbos.VSTSClient completed with a green check mark](/images/2018/20180910/2018_09_10-12-rajbos.VSTSClient.png)  

## Status badge
If you want to show your build status on a project page, you can also get the build status badge for the project, right from Azure DevOps.  
Note: you could do that for any project before.  

Go to the build definition, find the menu, go to `status badge`:    
![Pipeline menu behind the three dots with the Status badge option highlighted](/images/2018/20180910/2018_09_10-12-Status-Badge-Create.png)  

And copy the necessary code/markdown into the place you want to show it.  
![Status badge dialog with the build succeeded badge, the image URL and sample Markdown](/images/2018/20180910/2018_09_10-12-Status-badge.png)  

And the end result inside the readme of my repository:  
![README.md of rajbos/VSTSClient on GitHub showing the build succeeded badge](/images/2018/20180910/2018_09_10-View-badge.png)  

## Email notification
Because I have an email address connected to my GitHub account, I also receive pipeline notifications by email:  
![Email from Azure DevOps in Gmail: Build succeeded for rajbos.VSTSClient, ran for 3 minutes](/images/2018/20180910/2018_09_10-Email-notification.png)  

## Triggers
You have all the regular options for your pipeline available. For example: the new Azure DevOps project has been provisioned with a continuous integration trigger: this way, each commit will trigger a new build and will let the committer know how the build went.  
![Triggers tab of the pipeline with continuous integration and pull request validation enabled for rajbos/VSTSClient](/images/2018/20180910/2018_09_10-13-Triggers.png)  

## Want more?
Since you now have an Azure DevOps project available, you can also enable other features for this project. This way you can leverage the powerful options Azure DevOps gives you. 

Go to `Project settings`--> `Services` and enable the services you like to use.
![Project settings Services page where only Pipelines is switched on and Boards, Repos, Artifacts and Test Plans are off](/images/2018/20180910/2018_09_10-15Settings-Services.png)  

Reload the page and the enabled services are available. Here I enabled the `Boards` service:   
![Azure DevOps menu with the Boards hub back: Work Items, Boards, Backlogs, Sprints and Queries](/images/2018/20180910/2018-09_10-Work-Items-Boards.png) 

I also wrote about [combining the best of GitHub and Azure DevOps](/blog/2021/04/23/GitHub-and-Azure-DevOps-best-of-both-worlds).
