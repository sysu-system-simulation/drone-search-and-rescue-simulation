% RUN_EXTENSIONS  The course-method extensions, in order.
%
% Run from the matlab/ folder AFTER run_all (Experiment 4 checks that it
% reproduces results/exp1_fleet_size.csv):
%
%     >> addpath('extensions'); run_extensions
%
%   check_markov       Lesson 3-2  moving person vs exact a(n) = a(0) P^n   fig6
%   check_ode          Lesson 5    simulation vs ODE dP/dt = lambda(1-P)     fig10
%   run_experiment4    Lesson 6    belief-map agents + paired tests          fig7, fig8
%   plot_terrain4                  four strategies on four terrains          fig11
%   run_experiment5    Lesson 3-2  strategies vs a moving person             fig9
%
% Experiments 4 and 5 run 400 replications each and take the longest.

here = fileparts(mfilename('fullpath'));
addpath(here);
fprintf('\n########## A. Markov-chain check ##########\n');   check_markov();
fprintf('\n########## B. ODE check ##########\n');            check_ode();
fprintf('\n########## C. Experiment 4: belief agents ##########\n'); run_experiment4(); plot_terrain4();
fprintf('\n########## D. Experiment 5: moving person ##########\n');  run_experiment5();
fprintf('\nExtensions done. New outputs: results/exp4..exp7, figures/fig6..fig11.\n');
