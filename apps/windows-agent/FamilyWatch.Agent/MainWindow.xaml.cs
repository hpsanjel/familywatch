using System.Windows;
using FamilyWatch.Agent.ViewModels;

namespace FamilyWatch.Agent;

public partial class MainWindow : Window
{
    public MainWindow(MainViewModel viewModel)
    {
        InitializeComponent();
        DataContext = viewModel;
    }
}
